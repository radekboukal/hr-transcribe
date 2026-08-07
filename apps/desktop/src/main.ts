import path from "node:path";

import { fileURLToPath } from "node:url";

import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, shell } from "electron";

import fs from "node:fs";

import {
  clampManualWhisperThreads,
  detectHardware,
  formatSupportedAudioExtensionsList,
  loadProfiles,
  matchProfile,
  recommendWhisperThreads,
  resolveFfmpegBinaryPath,
  resolveTranscribeArtifacts,
  resolveWhisperThreads,
  runTranscribeJob,
  SUPPORTED_AUDIO_EXTENSIONS,
  TranscribeCancelledError,
  transcodeToWhisperWav,
  validateAudioInputAsync,
  validateAudioInputSync,
  type TranscribeProgress,
} from "@prepisovac/core";

import {

  ensureArtifact,

  getArtifactEntry,

  getArtifactInstallPath,

  getArtifactStorageDirs,

  isArtifactInstalled,

  loadRegistry,

  type ArtifactLogger,

} from "@prepisovac/artifacts";

import {
  AUDIO_NORMALIZATION_OPTIONS,
  LlamaCppSummarizer,
  LOCAL_SUMMARY_MODEL_ID,
  MAX_WHISPER_PROMPT_CHARS,
  SPEAKER_DIARIZATION_LANGUAGES,
  SPEAKER_DIARIZATION_MODEL_ID,
  WHISPER_DECODE_MODES,
  TranscriptionQueue,
  findLlamaBinaryInPackDir,
  isLocalSummarySupported,
  llamaBinaryNames,
  resolveLlamaPackChain,
} from "@prepisovac/core";

import { MockSttBackend, WhisperCppBackend } from "@prepisovac/stt";

import { resolveAppRoot } from "./appPaths.js";

import { selectSttBackendMode } from "./backendSelect.js";

import {

  getLogDirectory,

  getLogFilePath,

  initAppLogger,

  logError,

  logInfo,

  logWarn,

  readLogTail,

} from "./appLogger.js";

import {
  mergeAppSettings,
  readAppSettings,
  whisperThreadsOverrideFromSettings,
  writeAppSettings,
  type AppSettings,
  type WhisperThreadsMode,
} from "./userSettings.js";
import {
  getAppAboutInfo,
  PRODUCT_NAME,
  PROJECT_URL,
  type BackendModeLabel,
} from "./appInfo.js";
import { resolveAppWindowIcon } from "./appIcon.js";



const __dirname = path.dirname(fileURLToPath(import.meta.url));

const windowIcon = resolveAppWindowIcon(__dirname);

function browserWindowIconOptions(): { icon?: Electron.NativeImage } {
  return windowIcon ? { icon: windowIcon } : {};
}



function appRoot(): string {

  return resolveAppRoot(__dirname);

}



function configPath(...parts: string[]): string {

  return path.join(appRoot(), "config", ...parts);

}



// Must run before the first app.getPath("userData") — Electron derives that path
// from the app name, and an ASCII name keeps whisper.cpp argv free of diacritics.
app.setName("Prepisovac");

function userDataDir(): string {

  return app.getPath("userData");

}



const artifactLogger: ArtifactLogger = {

  info: (message, extra) => logInfo(message, extra),

  warn: (message, extra) => logWarn(message, extra),

  error: (message, extra) => logError(message, extra),

};



function getRegistry() {

  return loadRegistry(configPath("registry.json"));

}



function getBackend() {

  const mode = selectSttBackendMode({

    isPackaged: app.isPackaged,

    useWhisperEnv: process.env.PREPISOVAC_USE_WHISPER === "1",

  });

  if (mode === "whisper") {

    return new WhisperCppBackend({ registry: getRegistry() });

  }

  return new MockSttBackend();

}



function backendModeLabel(): BackendModeLabel {

  return selectSttBackendMode({

    isPackaged: app.isPackaged,

    useWhisperEnv: process.env.PREPISOVAC_USE_WHISPER === "1",

  });

}



function profileOverrideFromUserSettings(): string | undefined {

  const id = readAppSettings(userDataDir()).profileOverrideId;

  return id || undefined;

}



async function artifactIdsForProfile(
  profileOverrideId?: string,
  speakerDiarizationPreview?: boolean
) {

  const override = profileOverrideId ?? profileOverrideFromUserSettings();
  const settings = readAppSettings(userDataDir());
  const diarize =
    speakerDiarizationPreview !== undefined
      ? speakerDiarizationPreview
      : settings.speakerDiarizationEnabled === true;
  const dataDir = userDataDir();

  return resolveTranscribeArtifacts({

    profilesDir: configPath("profiles"),

    profileOverrideId: override,

    speakerDiarizationEnabled: diarize,

    vadEnabled: settings.vadEnabled !== false,

    isPackInstalled: (packId) => isArtifactInstalled(dataDir, "pack", packId),

  });

}

/** ffmpeg CLI for the transcode + loudness step; null until the pack is downloaded. */
async function resolveFfmpegPathForJob(): Promise<string | null> {
  const { ffmpegPackId } = await artifactIdsForProfile();
  return resolveFfmpegBinaryPath(userDataDir(), ffmpegPackId);
}

/** Settings-derived part of a transcribe job, shared by the single run and the queue. */
async function transcribeJobSettings(appSettings: AppSettings) {
  const dataDir = userDataDir();
  return {
    profileOverrideId: profileOverrideFromUserSettings(),
    whisperThreadsOverride: whisperThreadsOverrideFromSettings(appSettings),
    speakerDiarizationEnabled: appSettings.speakerDiarizationEnabled === true,
    vadEnabled: appSettings.vadEnabled !== false,
    decodeMode: appSettings.decodeMode,
    whisperVocabulary: appSettings.whisperVocabulary,
    retryOnWeakTranscript: appSettings.retryOnWeakTranscript !== false,
    audioPreparation: {
      ffmpegPath: await resolveFfmpegPathForJob(),
      cacheDir: path.join(dataDir, "cache", "transcode"),
      normalization: appSettings.audioNormalization,
    },
    userDataDir: dataDir,
    profilesDir: configPath("profiles"),
    promptsDir: path.join(appRoot(), "prompts"),
    isPackInstalled: (packId: string) => isArtifactInstalled(dataDir, "pack", packId),
    onDiagnostic: (message: string, extra?: Record<string, unknown>) =>
      logInfo(message, extra),
  };
}



let mainWindow: BrowserWindow | null = null;

let settingsWindow: BrowserWindow | null = null;

let speakersWindow: BrowserWindow | null = null;

let logWindow: BrowserWindow | null = null;
let aboutWindow: BrowserWindow | null = null;

let activeJobAbort: AbortController | null = null;
let quitAfterJobCancel = false;

const transcriptionQueue = new TranscriptionQueue();
let queueRunning = false;
let queueItemAbort: AbortController | null = null;
let lastQueueNotifyAt = 0;

function hasActiveWork(): boolean {
  return activeJobAbort != null || queueRunning;
}

function cancelAllWork(): void {
  activeJobAbort?.abort();
  transcriptionQueue.cancelPending();
  queueItemAbort?.abort();
}

function finishActiveJob(controller: AbortController): void {
  if (activeJobAbort === controller) {
    activeJobAbort = null;
  }
  clearJobProgressBar();
  if (quitAfterJobCancel && !hasActiveWork()) {
    quitAfterJobCancel = false;
    app.quit();
  }
}

function notifyQueueChanged(force = true): void {
  // Progress events fire several times per second; only the state changes need to be
  // immediate, progress can be coalesced.
  const now = Date.now();
  if (!force && now - lastQueueNotifyAt < 500) return;
  lastQueueNotifyAt = now;
  const snapshot = transcriptionQueue.snapshot();
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send("queue:changed", snapshot);
  }
}

/** Serial runner — whisper already saturates the machine, parallel items only thrash. */
async function runQueueLoop(): Promise<void> {
  if (queueRunning) return;
  queueRunning = true;
  notifyQueueChanged();

  try {
    for (;;) {
      const next = transcriptionQueue.nextPending();
      if (!next) break;

      transcriptionQueue.markRunning(next.id);
      notifyQueueChanged();

      const controller = new AbortController();
      queueItemAbort = controller;

      try {
        const appSettings = readAppSettings(userDataDir());
        logInfo("queue:item start", { id: next.id, audioPath: next.audioPath });

        const result = await runTranscribeJob({
          ...(await transcribeJobSettings(appSettings)),
          audioPath: next.audioPath,
          language: next.language,
          backend: getBackend(),
          templateSection: next.templateSection,
          signal: controller.signal,
          onProgress: (progress) => {
            transcriptionQueue.updateProgress(next.id, progress);
            notifyQueueChanged(false);
          },
        });

        transcriptionQueue.markDone(next.id, result.transcriptPath);
        logInfo("queue:item done", {
          id: next.id,
          transcriptPath: result.transcriptPath,
          attempts: result.attempts,
        });
      } catch (err) {
        if (err instanceof TranscribeCancelledError) {
          transcriptionQueue.markCancelled(next.id);
          logInfo("queue:item cancelled", { id: next.id });
          notifyQueueChanged();
          break;
        }
        const message = err instanceof Error ? err.message : String(err);
        transcriptionQueue.markError(next.id, message);
        logError("queue:item failed", { id: next.id, error: message });
      } finally {
        queueItemAbort = null;
        notifyQueueChanged();
      }
    }
  } finally {
    queueRunning = false;
    notifyQueueChanged();
    if (quitAfterJobCancel && !hasActiveWork()) {
      quitAfterJobCancel = false;
      app.quit();
    }
  }
}



function notifySettingsChanged(): void {

  mainWindow?.webContents.send("settings:changed");

}



function openSettingsWindow(): void {

  if (settingsWindow && !settingsWindow.isDestroyed()) {

    settingsWindow.focus();

    return;

  }

  const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;

  settingsWindow = new BrowserWindow({

    width: 440,

    height: 620,

    minWidth: 360,

    minHeight: 480,

    parent,

    modal: Boolean(parent),

    title: `Konfigurace — ${PRODUCT_NAME}`,

    ...browserWindowIconOptions(),

    webPreferences: {

      preload: path.join(__dirname, "preload.js"),

      contextIsolation: true,

      nodeIntegration: false,

    },

  });

  settingsWindow.setMenuBarVisibility(false);

  void settingsWindow.loadFile(path.join(__dirname, "renderer", "settings.html"));

  settingsWindow.on("closed", () => {

    settingsWindow = null;

  });

}



function openSpeakersWindow(): void {

  if (speakersWindow && !speakersWindow.isDestroyed()) {

    speakersWindow.focus();

    return;

  }

  const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;

  speakersWindow = new BrowserWindow({

    width: 440,

    height: 420,

    minWidth: 360,

    minHeight: 320,

    parent,

    modal: Boolean(parent),

    title: `Rozpoznávání mluvčích — ${PRODUCT_NAME}`,

    ...browserWindowIconOptions(),

    webPreferences: {

      preload: path.join(__dirname, "preload.js"),

      contextIsolation: true,

      nodeIntegration: false,

    },

  });

  speakersWindow.setMenuBarVisibility(false);

  void speakersWindow.loadFile(path.join(__dirname, "renderer", "speakers.html"));

  speakersWindow.on("closed", () => {

    speakersWindow = null;

  });

}



function openLogWindow(): void {

  if (logWindow && !logWindow.isDestroyed()) {

    logWindow.focus();

    return;

  }

  const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;

  logWindow = new BrowserWindow({

    width: 760,

    height: 520,

    minWidth: 480,

    minHeight: 360,

    parent,

    modal: Boolean(parent),

    title: `Diagnostický log — ${PRODUCT_NAME}`,

    ...browserWindowIconOptions(),

    webPreferences: {

      preload: path.join(__dirname, "preload.js"),

      contextIsolation: true,

      nodeIntegration: false,

    },

  });

  logWindow.setMenuBarVisibility(false);

  void logWindow.loadFile(path.join(__dirname, "renderer", "log.html"));

  logWindow.on("closed", () => {

    logWindow = null;

  });

}



function openLogFolder(): void {

  const dir = getLogDirectory();

  fs.mkdirSync(dir, { recursive: true });

  void shell.openPath(dir);

}



/** Najde skutečný .txt na disku (whisper bez -of často vytvoří např. test.m4a.txt místo test.txt). */
function resolveTranscriptFileOnDisk(filePath: string): string {
  if (fs.existsSync(filePath)) return filePath;
  const dir = path.dirname(filePath);
  const stem = path.basename(filePath, ".txt");
  if (!fs.existsSync(dir) || !stem) return filePath;
  try {
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith(".txt")) continue;
      const base = name.slice(0, -4);
      if (base === stem || base.startsWith(`${stem}.`)) {
        const candidate = path.join(dir, name);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  } catch {
    /* ignore */
  }
  return filePath;
}



function openAboutWindow(): void {
  if (aboutWindow && !aboutWindow.isDestroyed()) {
    aboutWindow.focus();
    return;
  }
  const parent = mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
  aboutWindow = new BrowserWindow({
    width: 440,
    height: 480,
    minWidth: 360,
    minHeight: 400,
    parent,
    modal: Boolean(parent),
    title: `O aplikaci — ${PRODUCT_NAME}`,
    ...browserWindowIconOptions(),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  aboutWindow.setMenuBarVisibility(false);
  void aboutWindow.loadFile(path.join(__dirname, "renderer", "about.html"));
  aboutWindow.on("closed", () => {
    aboutWindow = null;
  });
}



function sendJobProgress(progress: TranscribeProgress): void {
  mainWindow?.webContents.send("job:progress", progress);
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (progress.percent != null && progress.percent >= 0 && progress.percent <= 100) {
    mainWindow.setProgressBar(progress.percent / 100);
  } else if (progress.phase === "transcribing" || progress.phase === "starting") {
    mainWindow.setProgressBar(2);
  }
}



function clearJobProgressBar(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setProgressBar(-1);
  }
}



function buildApplicationMenu(): Menu {

  const isMac = process.platform === "darwin";

  const template: Electron.MenuItemConstructorOptions[] = [

    ...(isMac

      ? [

          {

            label: app.name,

            submenu: [

              {

                label: "O aplikaci…",

                click: () => openAboutWindow(),

              },

              { type: "separator" as const },

              { role: "services" as const },

              { type: "separator" as const },

              { role: "hide" as const },

              { role: "hideOthers" as const },

              { role: "unhide" as const },

              { type: "separator" as const },

              { role: "quit" as const },

            ],

          },

        ]

      : []),

    {

      label: "Soubor",

      submenu: [

        {

          label: "O aplikaci…",

          click: () => openAboutWindow(),

        },

        { type: "separator" },

        {

          label: "Zobrazit diagnostický log…",

          click: () => openLogWindow(),

        },

        {

          label: "Otevřít složku s logem",

          click: () => openLogFolder(),

        },

        { type: "separator" },

        isMac ? { role: "close" } : { role: "quit", label: "Ukončit" },

      ],

    },

    {

      label: "Nastavení",

      submenu: [

        {

          label: "Konfigurace hardware a profilů…",

          accelerator: "CmdOrCtrl+,",

          click: () => openSettingsWindow(),

        },

        {

          label: "Rozpoznávání mluvčích…",

          click: () => openSpeakersWindow(),

        },

      ],

    },

  ];

  return Menu.buildFromTemplate(template);

}



function createWindow(): void {

  const win = new BrowserWindow({

    width: 560,

    height: 780,

    minWidth: 360,

    minHeight: 560,

    ...browserWindowIconOptions(),

    webPreferences: {

      preload: path.join(__dirname, "preload.js"),

      contextIsolation: true,

      nodeIntegration: false,

    },

  });



  mainWindow = win;

  win.on("closed", () => {

    if (mainWindow === win) mainWindow = null;

  });



  void win.loadFile(path.join(__dirname, "renderer", "index.html"));

}



function registerProcessLogHandlers(): void {

  process.on("uncaughtException", (err) => {

    logError("uncaughtException", { error: err.message, stack: err.stack });

  });

  process.on("unhandledRejection", (reason) => {

    logError("unhandledRejection", {

      error: reason instanceof Error ? reason.message : String(reason),

    });

  });

}



app.whenReady().then(() => {

  const ud = userDataDir();

  initAppLogger(ud);

  logInfo("Application starting", {

    version: app.getVersion(),

    isPackaged: app.isPackaged,

    userDataDir: ud,

    platform: process.platform,

    arch: process.arch,

  });

  registerProcessLogHandlers();



  Menu.setApplicationMenu(buildApplicationMenu());



  ipcMain.handle("settings:get", async () => readAppSettings(userDataDir()));



  ipcMain.handle(

    "settings:set",

    async (_evt, input: Partial<AppSettings>) => {
      const current = readAppSettings(userDataDir());
      const hw = await detectHardware();

      const merged = mergeAppSettings(current, input);

      const mode: WhisperThreadsMode =
        merged.whisperThreadsMode === "manual" ? "manual" : "auto";
      merged.whisperThreadsMode = mode;
      if (mode === "manual" && merged.whisperThreads != null) {
        merged.whisperThreads = clampManualWhisperThreads(hw, merged.whisperThreads);
      } else if (mode === "auto") {
        merged.whisperThreads = undefined;
      }

      logInfo("settings:set", { ...merged });

      writeAppSettings(userDataDir(), merged);

      notifySettingsChanged();

      return readAppSettings(userDataDir());
    }

  );



  ipcMain.handle("app:meta", async () => ({

    backendMode: backendModeLabel(),

    isPackaged: app.isPackaged,

  }));



  ipcMain.handle("app:about", async () => getAppAboutInfo(backendModeLabel()));

  // Single source of truth for the choices rendered in the settings window.
  ipcMain.handle("app:options", () => ({
    decodeModes: WHISPER_DECODE_MODES,
    audioNormalizations: AUDIO_NORMALIZATION_OPTIONS,
    maxVocabularyChars: MAX_WHISPER_PROMPT_CHARS,
    diarizationLanguages: SPEAKER_DIARIZATION_LANGUAGES,
    diarizationModelId: SPEAKER_DIARIZATION_MODEL_ID,
  }));



  ipcMain.handle("storage:getInfo", async (_evt, profileOverridePreview?: string, speakerDiarizationPreview?: boolean) => {

    const { packId, modelId, ffmpegPackId } = await artifactIdsForProfile(
      profileOverridePreview,
      speakerDiarizationPreview
    );

    const dataDir = userDataDir();

    const dirs = getArtifactStorageDirs(dataDir);

    return {

      userDataDir: dataDir,

      ...dirs,

      packId,

      modelId,

      ffmpegPackId,

      packInstallPath: getArtifactInstallPath(dataDir, "pack", packId),

      modelInstallPath: getArtifactInstallPath(dataDir, "model", modelId),

      ffmpegInstallPath: getArtifactInstallPath(dataDir, "pack", ffmpegPackId),

      logFilePath: getLogFilePath(),

    };

  });



  ipcMain.handle("log:getContent", async () => ({

    path: getLogFilePath(),

    content: readLogTail(),

  }));



  ipcMain.handle("log:openFolder", async () => {

    openLogFolder();

    return true;

  });



  ipcMain.handle("hw:get", async (_evt, profileOverridePreview?: string) => {
    const hw = await detectHardware();
    const profiles = loadProfiles(configPath("profiles"));
    const settings = readAppSettings(userDataDir());
    const override =
      profileOverridePreview?.trim() ||
      settings.profileOverrideId?.trim() ||
      undefined;
    const profile = matchProfile(hw, profiles, override);
    const userOverride = whisperThreadsOverrideFromSettings(settings);
    const recommendedThreads = recommendWhisperThreads(hw, profile.prefer.acceleration);
    const effectiveThreads = resolveWhisperThreads({
      hw,
      profile,
      userThreadsOverride: userOverride,
    });
    const maxManualThreads = clampManualWhisperThreads(hw, 999);

    logInfo("hw:get", {
      profileId: profile.id,
      ramGb: hw.ramGb,
      os: hw.os,
      arch: hw.arch,
      cpuLogicalCores: hw.cpuLogicalCores,
      recommendedThreads,
      effectiveThreads,
    });

    return {
      hw,
      profileId: profile.id,
      profile,
      effectiveAcceleration: profile.prefer.acceleration,
      recommendedThreads,
      effectiveThreads,
      maxManualThreads,
      threadsMode: settings.whisperThreadsMode ?? "auto",
    };
  });



  ipcMain.handle("profiles:list", async () => {

    return loadProfiles(configPath("profiles"));

  });



  ipcMain.handle(

    "readiness:get",

    async (_evt, profileOverridePreview?: string, speakerDiarizationPreview?: boolean) => {

      const resolved = await artifactIdsForProfile(

        profileOverridePreview,

        speakerDiarizationPreview

      );

      const { profileId, acceleration, packId, packChain, packFallbackUsed, modelId, ffmpegPackId, vadModelId } =
        resolved;

      const dataDir = userDataDir();

      const packInstalled = isArtifactInstalled(dataDir, "pack", packId);
      const modelInstalled = isArtifactInstalled(dataDir, "model", modelId);
      const ffmpegInstalled = isArtifactInstalled(dataDir, "pack", ffmpegPackId);
      // VAD is an optional accelerator, not a prerequisite — a missing model only
      // means transcription runs without silence trimming.
      const vadInstalled =
        vadModelId == null ? true : isArtifactInstalled(dataDir, "model", vadModelId);

      return {

        profileId,

        acceleration,

        packId,

        packChain,

        packFallbackUsed,

        modelId,

        ffmpegPackId,

        vadModelId,

        packInstalled,

        modelInstalled,

        ffmpegInstalled,

        vadInstalled,

        backendMode: backendModeLabel(),

        readyForWhisper: packInstalled && modelInstalled && ffmpegInstalled,

      };

    }

  );



  ipcMain.handle(

    "artifacts:ensure",

    async (_evt, input: { kind: "pack" | "model"; id: string }) => {

      logInfo("artifacts:ensure", input);

      try {

        await ensureArtifact({

          id: input.id,

          kind: input.kind,

          registry: getRegistry(),

          userDataDir: userDataDir(),

          logger: artifactLogger,

        });

        logInfo("artifacts:ensure done", input);

        return { ok: true };

      } catch (err) {

        logError("artifacts:ensure failed", {

          ...input,

          error: err instanceof Error ? err.message : String(err),

        });

        throw err;

      }

    }

  );



  ipcMain.handle("artifacts:import", async (_evt, kind: "pack" | "model", id: string) => {

    const result = await dialog.showOpenDialog({

      properties: ["openFile"],

      filters: [{ name: "ZIP / model", extensions: ["zip", "bin"] }],

    });

    if (result.canceled || !result.filePaths[0]) return { ok: false };

    logInfo("artifacts:import", { kind, id, importPath: result.filePaths[0] });

    try {

      await ensureArtifact({

        id,

        kind,

        registry: getRegistry(),

        userDataDir: userDataDir(),

        importPath: result.filePaths[0],

        skipShaVerify: true,

        logger: artifactLogger,

      });

      logInfo("artifacts:import done", { kind, id });

      return { ok: true };

    } catch (err) {

      logError("artifacts:import failed", {

        kind,

        id,

        error: err instanceof Error ? err.message : String(err),

      });

      throw err;

    }

  });



  ipcMain.handle("job:cancel", () => {
    if (!activeJobAbort) {
      return { ok: false as const };
    }
    activeJobAbort.abort();
    return { ok: true as const };
  });



  ipcMain.handle(

    "job:run",

    async (

      _evt,

      input: {

        audioPath: string;

        language: "cs" | "en";

        profileOverrideId?: string;

        templateSection?: string;

        transcriptAnchorPath?: string;

      }

    ) => {

      if (queueRunning) {
        throw new Error(
          "QUEUE_BUSY: Právě běží fronta přepisů. Počkejte na dokončení, nebo frontu zastavte."
        );
      }

      const appSettings = readAppSettings(userDataDir());
      const whisperOverride = whisperThreadsOverrideFromSettings(appSettings);

      logInfo("job:run start", {
        audioPath: input.audioPath,
        language: input.language,
        templateSection: input.templateSection,
        whisperThreadsMode: appSettings.whisperThreadsMode ?? "auto",
        whisperThreadsOverride: whisperOverride,
        speakerDiarizationEnabled: appSettings.speakerDiarizationEnabled === true,
        vadEnabled: appSettings.vadEnabled !== false,
        decodeMode: appSettings.decodeMode,
        audioNormalization: appSettings.audioNormalization,
      });

      const backend = getBackend();
      const controller = new AbortController();
      activeJobAbort = controller;

      try {

        const result = await runTranscribeJob({

          ...(await transcribeJobSettings(appSettings)),

          audioPath: input.audioPath,

          transcriptAnchorPath: input.transcriptAnchorPath,

          language: input.language,

          backend,

          templateSection: input.templateSection,

          signal: controller.signal,

          onProgress: (progress) => {
            sendJobProgress(progress);
          },

        });

        logInfo("job:run done", {

          transcriptPath: result.transcriptPath,

          transcriptLength: result.transcript.length,

          attempts: result.attempts,

          audioPrepared: result.audioPrepared,

          packFallbackUsed: result.packFallbackUsed,

        });

        return result;

      } catch (err) {

        if (err instanceof TranscribeCancelledError) {

          logInfo("job:run cancelled");

          throw err;

        }

        logError("job:run failed", {

          error: err instanceof Error ? err.message : String(err),

        });

        throw err;

      } finally {

        finishActiveJob(controller);

      }

    }

  );



  ipcMain.handle("queue:list", () => transcriptionQueue.snapshot());

  ipcMain.handle(
    "queue:add",
    (
      _evt,
      input: {
        audioPaths: string[];
        language: "cs" | "en";
        templateSection?: string;
      }
    ) => {
      const valid: string[] = [];
      const rejected: { path: string; message: string }[] = [];
      for (const audioPath of input.audioPaths) {
        const validation = validateAudioInputSync(audioPath);
        if (validation.ok) valid.push(audioPath);
        else rejected.push({ path: audioPath, message: validation.message });
      }

      const added = transcriptionQueue.add(
        valid.map((audioPath) => ({
          audioPath,
          language: input.language,
          templateSection: input.templateSection,
        }))
      );

      logInfo("queue:add", { added: added.length, rejected: rejected.length });
      notifyQueueChanged();
      return { added: added.length, rejected, snapshot: transcriptionQueue.snapshot() };
    }
  );

  ipcMain.handle("queue:remove", (_evt, id: string) => {
    if (transcriptionQueue.runningItemId() === id) {
      queueItemAbort?.abort();
    } else {
      transcriptionQueue.remove(id);
    }
    notifyQueueChanged();
    return transcriptionQueue.snapshot();
  });

  ipcMain.handle("queue:clearFinished", () => {
    transcriptionQueue.clearFinished();
    notifyQueueChanged();
    return transcriptionQueue.snapshot();
  });

  ipcMain.handle("queue:start", async () => {
    if (activeJobAbort) {
      return { ok: false as const, error: "Právě běží jednotlivý přepis." };
    }
    void runQueueLoop();
    return { ok: true as const };
  });

  ipcMain.handle("queue:stop", () => {
    const cancelled = transcriptionQueue.cancelPending();
    queueItemAbort?.abort();
    notifyQueueChanged();
    return { ok: true as const, cancelled };
  });

  ipcMain.handle("localSummary:getStatus", async () => {
    const hw = await detectHardware();
    const profile = matchProfile(
      hw,
      loadProfiles(configPath("profiles")),
      profileOverrideFromUserSettings()
    );
    const dataDir = userDataDir();
    const packChain = resolveLlamaPackChain(hw.os, profile.prefer.acceleration);
    const installedPackId =
      packChain.find((id) => isArtifactInstalled(dataDir, "pack", id)) ?? null;

    return {
      supported: isLocalSummarySupported(hw.ramGb),
      ramGb: hw.ramGb,
      enabled: readAppSettings(dataDir).localSummaryEnabled === true,
      packChain,
      packId: installedPackId ?? packChain[0]!,
      modelId: LOCAL_SUMMARY_MODEL_ID,
      packInstalled: installedPackId != null,
      modelInstalled: isArtifactInstalled(dataDir, "model", LOCAL_SUMMARY_MODEL_ID),
    };
  });

  ipcMain.handle(
    "localSummary:run",
    async (
      _evt,
      input: {
        transcript: string;
        language: "cs" | "en";
        templateSection?: string;
      }
    ) => {
      const hw = await detectHardware();
      const profile = matchProfile(
        hw,
        loadProfiles(configPath("profiles")),
        profileOverrideFromUserSettings()
      );
      const dataDir = userDataDir();
      const packChain = resolveLlamaPackChain(hw.os, profile.prefer.acceleration);
      const packId = packChain.find((id) => isArtifactInstalled(dataDir, "pack", id));
      const packDir = packId ? getArtifactInstallPath(dataDir, "pack", packId) : null;
      const modelDir = getArtifactInstallPath(dataDir, "model", LOCAL_SUMMARY_MODEL_ID);

      if (!packDir || !modelDir) {
        throw new Error(
          "LLM_MODEL_MISSING: Lokální shrnutí není připravené — stáhněte nástroj a model v nastavení."
        );
      }

      const binaryPath = findLlamaBinaryInPackDir(packDir, llamaBinaryNames(hw.os));
      if (!binaryPath) {
        throw new Error("LLM_BINARY_MISSING: V balíčku llama.cpp chybí spustitelný soubor.");
      }

      const modelEntry = getArtifactEntry(getRegistry(), LOCAL_SUMMARY_MODEL_ID, "model");
      const modelPath = path.join(modelDir, modelEntry.asset);

      const summarizer = new LlamaCppSummarizer({
        binaryPath,
        modelPath,
        threads: resolveWhisperThreads({ hw, profile }),
        gpuLayers: profile.prefer.acceleration === "cpu" ? 0 : 999,
      });

      const controller = new AbortController();
      activeJobAbort = controller;
      logInfo("localSummary:run start", { packId, transcriptLength: input.transcript.length });

      try {
        const result = await summarizer.summarize({
          transcript: input.transcript,
          language: input.language,
          templateSection: input.templateSection,
          signal: controller.signal,
          onProgress: (progress) => {
            sendJobProgress({
              phase: progress.phase === "done" ? "done" : "transcribing",
              percent: null,
              elapsedMs: progress.elapsedMs,
              etaMs: null,
              message: progress.message,
            });
          },
        });
        logInfo("localSummary:run done", {
          summaryLength: result.summary.length,
          truncated: result.truncated,
          elapsedMs: result.elapsedMs,
        });
        return result;
      } catch (err) {
        logError("localSummary:run failed", {
          error: err instanceof Error ? err.message : String(err),
        });
        throw err;
      } finally {
        finishActiveJob(controller);
      }
    }
  );

  ipcMain.handle("dialog:openAudio", async () => {

    const result = await dialog.showOpenDialog({

      properties: ["openFile"],

      filters: [

        { name: "Audio", extensions: [...SUPPORTED_AUDIO_EXTENSIONS] },

      ],

    });

    if (result.canceled || !result.filePaths[0]) return null;

    const validation = validateAudioInputSync(result.filePaths[0]);

    if (!validation.ok) return null;

    logInfo("dialog:openAudio", { path: result.filePaths[0] });

    return result.filePaths[0];

  });



  ipcMain.handle("dialog:openAudioMulti", async () => {

    const result = await dialog.showOpenDialog({

      properties: ["openFile", "multiSelections"],

      filters: [{ name: "Audio", extensions: [...SUPPORTED_AUDIO_EXTENSIONS] }],

    });

    if (result.canceled) return [];

    const accepted = result.filePaths.filter((p) => validateAudioInputSync(p).ok);

    logInfo("dialog:openAudioMulti", {
      selected: result.filePaths.length,
      accepted: accepted.length,
    });

    return accepted;

  });

  ipcMain.handle("audio:validatePath", async (_evt, filePath: string) => {

    return validateAudioInputAsync(filePath);

  });



  ipcMain.handle("audio:getSupportedFormats", () => ({

    extensions: [...SUPPORTED_AUDIO_EXTENSIONS],

    label: formatSupportedAudioExtensionsList(),

  }));



  ipcMain.handle("dialog:offerTranscode", async (_evt, detail: string) => {

    const parent =

      mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;

    const result = parent

      ? await dialog.showMessageBox(parent, {

          type: "question",

          title: "Převod nahrávky",

          message: "Převést nahrávku na WAV pro přepis?",

          detail,

          buttons: ["Převést na WAV", "Zrušit"],

          defaultId: 0,

          cancelId: 1,

        })

      : await dialog.showMessageBox({

          type: "question",

          title: "Převod nahrávky",

          message: "Převést nahrávku na WAV pro přepis?",

          detail,

          buttons: ["Převést na WAV", "Zrušit"],

          defaultId: 0,

          cancelId: 1,

        });

    return result.response === 0;

  });



  ipcMain.handle("audio:transcodeForWhisper", async (_evt, audioPath: string) => {

    const { ffmpegPackId } = await artifactIdsForProfile();

    const dataDir = userDataDir();

    const ffmpegPath = resolveFfmpegBinaryPath(dataDir, ffmpegPackId);

    if (!ffmpegPath) {

      throw new Error(

        "FFMPEG_MISSING: Chybí ffmpeg — v kroku 1 stáhněte potřebné soubory (včetně převodu audio)."

      );

    }

    const outDir = path.join(dataDir, "cache", "transcode");

    logInfo("audio:transcodeForWhisper start", { audioPath, ffmpegPackId });

    const wavPath = await transcodeToWhisperWav(audioPath, outDir, ffmpegPath);

    logInfo("audio:transcodeForWhisper done", { audioPath, wavPath });

    return wavPath;

  });



  ipcMain.handle("clipboard:write", (_evt, text: string) => {

    clipboard.writeText(text);

    return true;

  });



  ipcMain.handle("shell:showItemInFolder", async (_evt, filePath: string) => {

    const resolved = resolveTranscriptFileOnDisk(filePath);

    if (fs.existsSync(resolved)) {
      shell.showItemInFolder(resolved);
      return { ok: true };
    }

    const dir = path.dirname(resolved);
    if (fs.existsSync(dir)) {
      const err = await shell.openPath(dir);
      return { ok: !err, error: err || undefined };
    }

    return { ok: false, error: "Složka neexistuje." };

  });



  ipcMain.handle("shell:openExternal", async (_evt, url: string) => {
    // Only the project link is opened from the renderer; anything else is a bug.
    if (url !== PROJECT_URL) return { ok: false, error: "Nepovolený odkaz." };
    await shell.openExternal(url);
    return { ok: true };
  });

  ipcMain.handle("shell:openPath", async (_evt, filePath: string) => {

    const resolved = resolveTranscriptFileOnDisk(filePath);

    if (!fs.existsSync(resolved)) {

      return { ok: false, error: "Soubor neexistuje." };

    }

    const err = await shell.openPath(resolved);

    return { ok: !err, error: err || undefined };

  });



  createWindow();



  app.on("before-quit", (event) => {

    if (!hasActiveWork() || quitAfterJobCancel) return;

    event.preventDefault();

    const parent =

      mainWindow && !mainWindow.isDestroyed() ? mainWindow : null;

    const messageOptions: Electron.MessageBoxSyncOptions = {

      type: "warning",

      title: "Probíhá přepis",

      message: "Přepis ještě neskončil.",

      detail:

        "Počkejte na dokončení, zastavte přepis a ukončete aplikaci, nebo ponechte aplikaci otevřenou.",

      buttons: ["Počkat", "Zastavit a ukončit", "Zpět"],

      defaultId: 0,

      cancelId: 2,

    };

    const choice = parent

      ? dialog.showMessageBoxSync(parent, messageOptions)

      : dialog.showMessageBoxSync(messageOptions);

    if (choice === 1) {

      quitAfterJobCancel = true;

      cancelAllWork();

    }

  });



  app.on("activate", () => {

    if (BrowserWindow.getAllWindows().length === 0) createWindow();

  });

});



app.on("window-all-closed", () => {

  logInfo("Application exiting");

  if (process.platform !== "darwin") app.quit();

});



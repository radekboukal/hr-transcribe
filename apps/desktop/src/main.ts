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
} from "@hr-transcribe/core";

import {

  ensureArtifact,

  getArtifactInstallPath,

  getArtifactStorageDirs,

  isArtifactInstalled,

  loadRegistry,

  type ArtifactLogger,

} from "@hr-transcribe/artifacts";

import { MockSttBackend, WhisperCppBackend } from "@hr-transcribe/stt";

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
  readAppSettings,
  whisperThreadsOverrideFromSettings,
  writeAppSettings,
  type WhisperThreadsMode,
} from "./userSettings.js";
import { getAppAboutInfo, type BackendModeLabel } from "./appInfo.js";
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

    useWhisperEnv: process.env.HR_TRANSCRIBE_USE_WHISPER === "1",

  });

  if (mode === "whisper") {

    return new WhisperCppBackend({ registry: getRegistry() });

  }

  return new MockSttBackend();

}



function backendModeLabel(): BackendModeLabel {

  return selectSttBackendMode({

    isPackaged: app.isPackaged,

    useWhisperEnv: process.env.HR_TRANSCRIBE_USE_WHISPER === "1",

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

  return resolveTranscribeArtifacts({

    profilesDir: configPath("profiles"),

    profileOverrideId: override,

    speakerDiarizationEnabled: diarize,

  });

}



let mainWindow: BrowserWindow | null = null;

let settingsWindow: BrowserWindow | null = null;

let speakersWindow: BrowserWindow | null = null;

let logWindow: BrowserWindow | null = null;
let aboutWindow: BrowserWindow | null = null;

let activeJobAbort: AbortController | null = null;
let quitAfterJobCancel = false;

function finishActiveJob(controller: AbortController): void {
  if (activeJobAbort === controller) {
    activeJobAbort = null;
  }
  clearJobProgressBar();
  if (quitAfterJobCancel) {
    quitAfterJobCancel = false;
    app.quit();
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

    title: "Konfigurace — HR Přepisovač",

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

    title: "Rozpoznávání mluvčích — HR Přepisovač",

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

    title: "Diagnostický log — HR Přepisovač",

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
    title: "O aplikaci — HR Přepisovač",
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

    async (
      _evt,
      input: {
        profileOverrideId?: string;
        whisperThreadsMode?: WhisperThreadsMode;
        whisperThreads?: number;
        speakerDiarizationEnabled?: boolean;
      }
    ) => {
      const current = readAppSettings(userDataDir());
      const hw = await detectHardware();

      const hasThreadsMode = input.whisperThreadsMode !== undefined;
      const hasThreads = input.whisperThreads !== undefined;
      const mode: WhisperThreadsMode = hasThreadsMode
        ? input.whisperThreadsMode === "manual"
          ? "manual"
          : "auto"
        : current.whisperThreadsMode === "manual"
          ? "manual"
          : "auto";

      let whisperThreads =
        hasThreads || hasThreadsMode
          ? input.whisperThreads
          : current.whisperThreads;
      if (mode === "manual" && whisperThreads != null) {
        whisperThreads = clampManualWhisperThreads(hw, whisperThreads);
      }

      const profileOverrideId =
        input.profileOverrideId !== undefined
          ? input.profileOverrideId
          : current.profileOverrideId;

      const speakerDiarizationEnabled =
        input.speakerDiarizationEnabled !== undefined
          ? input.speakerDiarizationEnabled === true
          : current.speakerDiarizationEnabled === true;

      const merged = {
        profileOverrideId,
        whisperThreadsMode: mode,
        whisperThreads: mode === "manual" ? whisperThreads : undefined,
        speakerDiarizationEnabled,
      };

      logInfo("settings:set", merged);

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

      const { profileId, packId, modelId, ffmpegPackId } = await artifactIdsForProfile(

        profileOverridePreview,

        speakerDiarizationPreview

      );

      const dataDir = userDataDir();

      return {

        profileId,

        packId,

        modelId,

        ffmpegPackId,

        packInstalled: isArtifactInstalled(dataDir, "pack", packId),

        modelInstalled: isArtifactInstalled(dataDir, "model", modelId),

        ffmpegInstalled: isArtifactInstalled(dataDir, "pack", ffmpegPackId),

        backendMode: backendModeLabel(),

        readyForWhisper:

          isArtifactInstalled(dataDir, "pack", packId) &&

          isArtifactInstalled(dataDir, "model", modelId) &&

          isArtifactInstalled(dataDir, "pack", ffmpegPackId),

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

      const appSettings = readAppSettings(userDataDir());
      const whisperOverride = whisperThreadsOverrideFromSettings(appSettings);

      logInfo("job:run start", {
        audioPath: input.audioPath,
        language: input.language,
        templateSection: input.templateSection,
        whisperThreadsMode: appSettings.whisperThreadsMode ?? "auto",
        whisperThreadsOverride: whisperOverride,
        speakerDiarizationEnabled: appSettings.speakerDiarizationEnabled === true,
      });

      const backend = getBackend();
      const controller = new AbortController();
      activeJobAbort = controller;

      try {

        const result = await runTranscribeJob({

          audioPath: input.audioPath,

          transcriptAnchorPath: input.transcriptAnchorPath,

          language: input.language,

          profileOverrideId: profileOverrideFromUserSettings(),

          whisperThreadsOverride: whisperOverride,

          speakerDiarizationEnabled: appSettings.speakerDiarizationEnabled === true,

          userDataDir: userDataDir(),

          profilesDir: configPath("profiles"),

          promptsDir: path.join(appRoot(), "prompts"),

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

    if (!activeJobAbort || quitAfterJobCancel) return;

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

      activeJobAbort.abort();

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



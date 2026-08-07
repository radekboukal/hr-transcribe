import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("prepisovac", {
  getAppMeta: () => ipcRenderer.invoke("app:meta"),
  getHardware: (profileOverrideId?: string) =>
    ipcRenderer.invoke("hw:get", profileOverrideId),
  listProfiles: () => ipcRenderer.invoke("profiles:list"),
  getReadiness: (profileOverrideId?: string, speakerDiarizationEnabled?: boolean) =>
    ipcRenderer.invoke("readiness:get", profileOverrideId, speakerDiarizationEnabled),
  ensureArtifact: (kind: "pack" | "model", id: string) =>
    ipcRenderer.invoke("artifacts:ensure", { kind, id }),
  openAudio: () => ipcRenderer.invoke("dialog:openAudio"),
  openAudioMulti: () => ipcRenderer.invoke("dialog:openAudioMulti") as Promise<string[]>,
  validateAudioPath: (filePath: string) =>
    ipcRenderer.invoke("audio:validatePath", filePath) as Promise<AudioInputValidationResult>,
  getSupportedAudioFormats: () =>
    ipcRenderer.invoke("audio:getSupportedFormats") as Promise<{
      extensions: string[];
      label: string;
    }>,
  offerTranscode: (detail: string) =>
    ipcRenderer.invoke("dialog:offerTranscode", detail) as Promise<boolean>,
  transcodeForWhisper: (audioPath: string) =>
    ipcRenderer.invoke("audio:transcodeForWhisper", audioPath) as Promise<string>,
  runJob: (input: {
    audioPath: string;
    language: "cs" | "en";
    profileOverrideId?: string;
    templateSection?: string;
    transcriptAnchorPath?: string;
  }) => ipcRenderer.invoke("job:run", input),
  cancelJob: () => ipcRenderer.invoke("job:cancel") as Promise<{ ok: boolean }>,
  importArtifact: (kind: "pack" | "model", id: string) =>
    ipcRenderer.invoke("artifacts:import", kind, id),
  copyToClipboard: (text: string) => ipcRenderer.invoke("clipboard:write", text),
  showInFolder: (filePath: string) =>
    ipcRenderer.invoke("shell:showItemInFolder", filePath) as Promise<{
      ok: boolean;
      error?: string;
    }>,
  openPath: (filePath: string) =>
    ipcRenderer.invoke("shell:openPath", filePath) as Promise<{ ok: boolean; error?: string }>,
  openExternal: (url: string) =>
    ipcRenderer.invoke("shell:openExternal", url) as Promise<{ ok: boolean; error?: string }>,
  getSettings: () => ipcRenderer.invoke("settings:get"),
  setSettings: (input: Partial<AppSettingsDto>) =>
    ipcRenderer.invoke("settings:set", input),
  listQueue: () => ipcRenderer.invoke("queue:list") as Promise<QueueSnapshotDto>,
  addToQueue: (input: {
    audioPaths: string[];
    language: "cs" | "en";
    templateSection?: string;
  }) =>
    ipcRenderer.invoke("queue:add", input) as Promise<{
      added: number;
      rejected: { path: string; message: string }[];
      snapshot: QueueSnapshotDto;
    }>,
  removeFromQueue: (id: string) =>
    ipcRenderer.invoke("queue:remove", id) as Promise<QueueSnapshotDto>,
  clearFinishedQueue: () =>
    ipcRenderer.invoke("queue:clearFinished") as Promise<QueueSnapshotDto>,
  startQueue: () =>
    ipcRenderer.invoke("queue:start") as Promise<{ ok: boolean; error?: string }>,
  stopQueue: () =>
    ipcRenderer.invoke("queue:stop") as Promise<{ ok: boolean; cancelled: number }>,
  getLocalSummaryStatus: () =>
    ipcRenderer.invoke("localSummary:getStatus") as Promise<LocalSummaryStatus>,
  runLocalSummary: (input: {
    transcript: string;
    language: "cs" | "en";
    templateSection?: string;
  }) =>
    ipcRenderer.invoke("localSummary:run", input) as Promise<{
      summary: string;
      truncated: boolean;
      elapsedMs: number;
    }>,
  onQueueChanged: (callback: (snapshot: QueueSnapshotDto) => void) => {
    const handler = (_evt: Electron.IpcRendererEvent, snapshot: QueueSnapshotDto) =>
      callback(snapshot);
    ipcRenderer.on("queue:changed", handler);
    return () => ipcRenderer.removeListener("queue:changed", handler);
  },
  getStorageInfo: (profileOverrideId?: string, speakerDiarizationEnabled?: boolean) =>
    ipcRenderer.invoke("storage:getInfo", profileOverrideId, speakerDiarizationEnabled),
  getLogContent: () => ipcRenderer.invoke("log:getContent"),
  openLogFolder: () => ipcRenderer.invoke("log:openFolder"),
  getAboutInfo: () => ipcRenderer.invoke("app:about"),
  getOptions: () => ipcRenderer.invoke("app:options") as Promise<AppOptions>,
  onJobProgress: (callback: (progress: JobProgress) => void) => {
    const handler = (_evt: Electron.IpcRendererEvent, progress: JobProgress) =>
      callback(progress);
    ipcRenderer.on("job:progress", handler);
    return () => ipcRenderer.removeListener("job:progress", handler);
  },
  onSettingsChanged: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on("settings:changed", handler);
    return () => ipcRenderer.removeListener("settings:changed", handler);
  },
});

export type AudioInputValidationResult =
  | { ok: true; extension: string; warning?: string }
  | { ok: false; code: string; message: string };

export type ReadinessInfo = {
  profileId: string;
  acceleration: string;
  packId: string;
  packChain: string[];
  packFallbackUsed: boolean;
  modelId: string;
  ffmpegPackId: string;
  vadModelId: string | null;
  packInstalled: boolean;
  modelInstalled: boolean;
  ffmpegInstalled: boolean;
  vadInstalled: boolean;
  backendMode: "whisper" | "mock";
  readyForWhisper: boolean;
};

export type JobProgress = {
  phase: "starting" | "preparing" | "transcribing" | "retrying" | "done" | "error";
  percent: number | null;
  elapsedMs: number;
  etaMs: number | null;
  message: string;
};

export type AppSettingsDto = {
  profileOverrideId?: string;
  whisperThreadsMode?: "auto" | "manual";
  whisperThreads?: number;
  speakerDiarizationEnabled?: boolean;
  vadEnabled?: boolean;
  decodeMode?: "smart" | "quality" | "balanced" | "fast";
  whisperVocabulary?: string;
  audioNormalization?: "off" | "loudnorm" | "speechnorm";
  retryOnWeakTranscript?: boolean;
  localSummaryEnabled?: boolean;
};

export type QueueItemDto = {
  id: string;
  audioPath: string;
  fileName: string;
  language: "cs" | "en";
  templateSection?: string;
  status: "pending" | "running" | "done" | "error" | "cancelled";
  progress: JobProgress | null;
  transcriptPath?: string;
  error?: string;
  addedAt: number;
  startedAt?: number;
  finishedAt?: number;
};

export type QueueSnapshotDto = {
  items: QueueItemDto[];
  running: boolean;
  pendingCount: number;
  doneCount: number;
  errorCount: number;
};

export type AppOptions = {
  decodeModes: { id: string; label: string; description: string }[];
  audioNormalizations: { id: string; label: string; description: string }[];
  maxVocabularyChars: number;
  /** Languages the tinydiarize model actually supports. */
  diarizationLanguages: string[];
  diarizationModelId: string;
};

export type LocalSummaryStatus = {
  supported: boolean;
  ramGb: number;
  enabled: boolean;
  packChain: string[];
  packId: string;
  modelId: string;
  packInstalled: boolean;
  modelInstalled: boolean;
};

export type AppAboutInfo = {
  productName: string;
  version: string;
  author: string;
  publisher: string;
  description: string;
  copyright: string;
  supportHint: string;
  projectUrl: string;
  appId: string;
  isPackaged: boolean;
  platform: string;
  arch: string;
  electronVersion: string;
  chromeVersion: string;
  backendMode: "whisper" | "mock";
};

export type StorageInfo = {
  userDataDir: string;
  runtimePacksDir: string;
  modelsDir: string;
  downloadCacheDir: string;
  packId: string;
  modelId: string;
  ffmpegPackId: string;
  packInstallPath: string | null;
  modelInstallPath: string | null;
  ffmpegInstallPath: string | null;
  logFilePath: string;
};

export type HardwareInfoResponse = {
  hw: {
    os: string;
    arch: string;
    ramGb: number;
    cpuLogicalCores: number;
    gpuCount: number;
    gpu: { vendor: string; name: string };
    accelerationsAvailable: string[];
  };
  profileId: string;
  effectiveAcceleration: string;
  recommendedThreads: number;
  effectiveThreads: number;
  maxManualThreads: number;
  threadsMode: "auto" | "manual";
};

export type PrepisovacApi = {
  getAppMeta: () => Promise<{ backendMode: "whisper" | "mock"; isPackaged: boolean }>;
  getHardware: (profileOverrideId?: string) => Promise<HardwareInfoResponse>;
  listProfiles: () => Promise<{ id: string }[]>;
  getReadiness: (
    profileOverrideId?: string,
    speakerDiarizationEnabled?: boolean
  ) => Promise<ReadinessInfo>;
  ensureArtifact: (kind: "pack" | "model", id: string) => Promise<{ ok: boolean }>;
  openAudio: () => Promise<string | null>;
  openAudioMulti: () => Promise<string[]>;
  validateAudioPath: (filePath: string) => Promise<AudioInputValidationResult>;
  getSupportedAudioFormats: () => Promise<{ extensions: string[]; label: string }>;
  offerTranscode: (detail: string) => Promise<boolean>;
  transcodeForWhisper: (audioPath: string) => Promise<string>;
  runJob: (input: {
    audioPath: string;
    language: "cs" | "en";
    profileOverrideId?: string;
    templateSection?: string;
    transcriptAnchorPath?: string;
  }) => Promise<{ transcript: string; promptFilled: string; transcriptPath?: string }>;
  cancelJob: () => Promise<{ ok: boolean }>;
  importArtifact: (kind: "pack" | "model", id: string) => Promise<{ ok: boolean }>;
  copyToClipboard: (text: string) => Promise<boolean>;
  showInFolder: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
  openPath: (filePath: string) => Promise<{ ok: boolean; error?: string }>;
  openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;
  getSettings: () => Promise<AppSettingsDto>;
  setSettings: (input: Partial<AppSettingsDto>) => Promise<AppSettingsDto>;
  listQueue: () => Promise<QueueSnapshotDto>;
  addToQueue: (input: {
    audioPaths: string[];
    language: "cs" | "en";
    templateSection?: string;
  }) => Promise<{
    added: number;
    rejected: { path: string; message: string }[];
    snapshot: QueueSnapshotDto;
  }>;
  removeFromQueue: (id: string) => Promise<QueueSnapshotDto>;
  clearFinishedQueue: () => Promise<QueueSnapshotDto>;
  startQueue: () => Promise<{ ok: boolean; error?: string }>;
  stopQueue: () => Promise<{ ok: boolean; cancelled: number }>;
  getLocalSummaryStatus: () => Promise<LocalSummaryStatus>;
  runLocalSummary: (input: {
    transcript: string;
    language: "cs" | "en";
    templateSection?: string;
  }) => Promise<{ summary: string; truncated: boolean; elapsedMs: number }>;
  onQueueChanged: (callback: (snapshot: QueueSnapshotDto) => void) => () => void;
  getStorageInfo: (
    profileOverrideId?: string,
    speakerDiarizationEnabled?: boolean
  ) => Promise<StorageInfo>;
  getLogContent: () => Promise<{ path: string; content: string }>;
  openLogFolder: () => Promise<boolean>;
  getAboutInfo: () => Promise<AppAboutInfo>;
  getOptions: () => Promise<AppOptions>;
  onJobProgress: (callback: (progress: JobProgress) => void) => () => void;
  onSettingsChanged: (callback: () => void) => () => void;
};

declare global {
  interface Window {
    prepisovac: PrepisovacApi;
  }
}

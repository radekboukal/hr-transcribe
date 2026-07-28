import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("hrTranscribe", {
  getAppMeta: () => ipcRenderer.invoke("app:meta"),
  getHardware: (profileOverrideId?: string) =>
    ipcRenderer.invoke("hw:get", profileOverrideId),
  listProfiles: () => ipcRenderer.invoke("profiles:list"),
  getReadiness: (profileOverrideId?: string, speakerDiarizationEnabled?: boolean) =>
    ipcRenderer.invoke("readiness:get", profileOverrideId, speakerDiarizationEnabled),
  ensureArtifact: (kind: "pack" | "model", id: string) =>
    ipcRenderer.invoke("artifacts:ensure", { kind, id }),
  openAudio: () => ipcRenderer.invoke("dialog:openAudio"),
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
  getSettings: () => ipcRenderer.invoke("settings:get"),
  setSettings: (input: {
    profileOverrideId?: string;
    whisperThreadsMode?: "auto" | "manual";
    whisperThreads?: number;
    speakerDiarizationEnabled?: boolean;
  }) => ipcRenderer.invoke("settings:set", input),
  getStorageInfo: (profileOverrideId?: string, speakerDiarizationEnabled?: boolean) =>
    ipcRenderer.invoke("storage:getInfo", profileOverrideId, speakerDiarizationEnabled),
  getLogContent: () => ipcRenderer.invoke("log:getContent"),
  openLogFolder: () => ipcRenderer.invoke("log:openFolder"),
  getAboutInfo: () => ipcRenderer.invoke("app:about"),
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
  packId: string;
  modelId: string;
  ffmpegPackId: string;
  packInstalled: boolean;
  modelInstalled: boolean;
  ffmpegInstalled: boolean;
  backendMode: "whisper" | "mock";
  readyForWhisper: boolean;
};

export type JobProgress = {
  phase: "starting" | "transcribing" | "done" | "error";
  percent: number | null;
  elapsedMs: number;
  etaMs: number | null;
  message: string;
};

export type AppAboutInfo = {
  productName: string;
  version: string;
  author: string;
  publisher: string;
  description: string;
  copyright: string;
  supportHint: string;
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

export type HrTranscribeApi = {
  getAppMeta: () => Promise<{ backendMode: "whisper" | "mock"; isPackaged: boolean }>;
  getHardware: (profileOverrideId?: string) => Promise<HardwareInfoResponse>;
  listProfiles: () => Promise<{ id: string }[]>;
  getReadiness: (
    profileOverrideId?: string,
    speakerDiarizationEnabled?: boolean
  ) => Promise<ReadinessInfo>;
  ensureArtifact: (kind: "pack" | "model", id: string) => Promise<{ ok: boolean }>;
  openAudio: () => Promise<string | null>;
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
  getSettings: () => Promise<{
    profileOverrideId?: string;
    whisperThreadsMode?: "auto" | "manual";
    whisperThreads?: number;
    speakerDiarizationEnabled?: boolean;
  }>;
  setSettings: (input: {
    profileOverrideId?: string;
    whisperThreadsMode?: "auto" | "manual";
    whisperThreads?: number;
    speakerDiarizationEnabled?: boolean;
  }) => Promise<{
    profileOverrideId?: string;
    whisperThreadsMode?: "auto" | "manual";
    whisperThreads?: number;
    speakerDiarizationEnabled?: boolean;
  }>;
  getStorageInfo: (
    profileOverrideId?: string,
    speakerDiarizationEnabled?: boolean
  ) => Promise<StorageInfo>;
  getLogContent: () => Promise<{ path: string; content: string }>;
  openLogFolder: () => Promise<boolean>;
  getAboutInfo: () => Promise<AppAboutInfo>;
  onJobProgress: (callback: (progress: JobProgress) => void) => () => void;
  onSettingsChanged: (callback: () => void) => () => void;
};

declare global {
  interface Window {
    hrTranscribe: HrTranscribeApi;
  }
}

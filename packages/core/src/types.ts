export type OsId = "darwin" | "win32" | "linux";
export type ArchId = "arm64" | "x64";
export type GpuVendor = "apple" | "nvidia" | "amd" | "intel" | "unknown";
export type Acceleration = "metal" | "cuda" | "vulkan" | "cpu";
export type LanguageCode = "cs" | "en";

export interface GpuInfo {
  vendor: GpuVendor;
  name: string;
}

export interface HardwareInfo {
  os: OsId;
  arch: ArchId;
  ramGb: number;
  cpuLogicalCores: number;
  gpuCount: number;
  gpu: GpuInfo;
  accelerationsAvailable: Acceleration[];
}

export interface ProfileMatchRules {
  os: OsId[];
  arch: ArchId[];
  ramGb?: { min?: number; max?: number };
  gpuVendor?: GpuVendor[];
}

export interface ProfilePrefer {
  acceleration: Acceleration;
  packId: string;
  modelId: string;
  languageDefault: LanguageCode;
}

export interface HardwareProfile {
  id: string;
  match: ProfileMatchRules;
  prefer: ProfilePrefer;
  whisper?: { threads: number | null; extraArgs: string[] };
  fallbackProfileId?: string;
  notes?: string;
}

export type TranscribePhase = "starting" | "transcribing" | "done" | "error";

export interface TranscribeProgress {
  phase: TranscribePhase;
  percent: number | null;
  elapsedMs: number;
  etaMs: number | null;
  message: string;
}

export interface TranscribeOptions {
  language: LanguageCode;
  packId: string;
  modelId: string;
  profileId: string;
  userDataDir: string;
  threads?: number | null;
  extraArgs?: string[];
  /** whisper.cpp tinydiarize (`-tdrz`); formats output as Speaker 1…N. */
  tinydiarize?: boolean;
  audioDurationSec?: number | null;
  onProgress?: (progress: TranscribeProgress) => void;
  signal?: AbortSignal;
}

export interface TranscribeResult {
  transcript: string;
  transcriptPath?: string;
  language: LanguageCode;
  profileId: string;
}

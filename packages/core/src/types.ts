import type { WhisperDecodeParams } from "./whisper/decodeProfiles.js";
import type { VadSettings } from "./whisper/vad.js";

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
  /**
   * Runtime packs tried in order when `packId` is not installed. Lets an accelerated
   * profile degrade to BLAS/CPU instead of failing or silently pretending to use a GPU.
   */
  packFallbackIds?: string[];
  modelId: string;
  languageDefault: LanguageCode;
}

/** Per-profile override of the first decode attempt; retries keep their escalation. */
export interface ProfileDecodeOverride {
  beamSize?: number;
  bestOf?: number;
  temperature?: number;
}

export interface HardwareProfile {
  id: string;
  match: ProfileMatchRules;
  prefer: ProfilePrefer;
  whisper?: {
    threads: number | null;
    extraArgs: string[];
    decode?: ProfileDecodeOverride;
  };
  fallbackProfileId?: string;
  notes?: string;
}

export type TranscribePhase =
  | "starting"
  | "preparing"
  | "transcribing"
  | "retrying"
  | "done"
  | "error";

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
  /** whisper.cpp `--prompt` — domain vocabulary and proper names. */
  initialPrompt?: string;
  /** Decode parameters for this attempt (`--beam-size`, `--best-of`, `--temperature`). */
  decode?: WhisperDecodeParams;
  /** Silero VAD; the backend downloads and resolves `modelId` like any other artifact. */
  vad?: { modelId: string; settings: VadSettings } | null;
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

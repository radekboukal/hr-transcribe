import type { Acceleration, HardwareInfo, HardwareProfile } from "../types.js";

const CPU_PROFILE_THREAD_CAP = 16;
const GPU_PROFILE_THREAD_CAP = 8;
const MANUAL_THREAD_CAP = 32;

export function cpuLogicalCoresForThreads(hw: Pick<HardwareInfo, "cpuLogicalCores">): number {
  return Math.max(1, hw.cpuLogicalCores);
}

/** Cores left for whisper after reserving one for OS/Electron. */
export function usableCpuThreads(hw: Pick<HardwareInfo, "cpuLogicalCores">): number {
  return Math.max(1, hw.cpuLogicalCores - 1);
}

export function recommendWhisperThreads(
  hw: Pick<HardwareInfo, "cpuLogicalCores">,
  acceleration: Acceleration
): number {
  const usable = usableCpuThreads(hw);
  if (acceleration === "cpu") {
    return Math.min(usable, CPU_PROFILE_THREAD_CAP);
  }
  return Math.min(usable, GPU_PROFILE_THREAD_CAP);
}

export function clampManualWhisperThreads(
  hw: Pick<HardwareInfo, "cpuLogicalCores">,
  threads: number
): number {
  const n = Math.floor(threads);
  const max = Math.min(usableCpuThreads(hw), MANUAL_THREAD_CAP);
  return Math.max(1, Math.min(n, max));
}

export interface ResolveWhisperThreadsInput {
  hw: Pick<HardwareInfo, "cpuLogicalCores">;
  profile: HardwareProfile;
  userThreadsOverride?: number | null;
}

export function resolveWhisperThreads(input: ResolveWhisperThreadsInput): number {
  const { hw, profile, userThreadsOverride } = input;
  if (userThreadsOverride != null && userThreadsOverride > 0) {
    return clampManualWhisperThreads(hw, userThreadsOverride);
  }
  const profileThreads = profile.whisper?.threads;
  if (profileThreads != null && profileThreads > 0) {
    return clampManualWhisperThreads(hw, profileThreads);
  }
  return recommendWhisperThreads(hw, profile.prefer.acceleration);
}

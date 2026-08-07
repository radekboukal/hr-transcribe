import type { HardwareProfile, OsId } from "../types.js";

/** CPU pack shipped for each OS — the last resort of every fallback chain. */
export function cpuPackIdForOs(os: OsId): string {
  if (os === "win32") return "whisper-win-x64-cpu";
  if (os === "linux") return "whisper-linux-x64-cpu";
  return "whisper-darwin-arm64-cpu";
}

/** Packs that only exist for one OS are remapped to that OS's CPU pack elsewhere. */
const OS_SPECIFIC_PACKS: Record<string, OsId> = {
  "whisper-darwin-arm64-metal": "darwin",
  "whisper-darwin-arm64-cpu": "darwin",
  "whisper-win-x64-cpu": "win32",
  "whisper-win-x64-blas": "win32",
  "whisper-win-x64-cuda11": "win32",
  "whisper-win-x64-cuda12": "win32",
  "whisper-win-x64-vulkan": "win32",
  "whisper-linux-x64-cpu": "linux",
  "whisper-linux-x64-cuda12": "linux",
  "whisper-linux-x64-vulkan": "linux",
};

/** Remap a pack id that does not exist on the current OS to that OS's CPU pack. */
export function resolvePackIdForOs(packId: string, os: OsId): string {
  const owner = OS_SPECIFIC_PACKS[packId];
  if (owner && owner !== os) return cpuPackIdForOs(os);
  return packId;
}

/**
 * Ordered pack candidates for a profile on the current OS: the preferred pack first,
 * then the profile's declared fallbacks, always ending with the OS CPU pack.
 */
export function resolvePackChainForOs(profile: HardwareProfile, os: OsId): string[] {
  const raw = [
    profile.prefer.packId,
    ...(profile.prefer.packFallbackIds ?? []),
    cpuPackIdForOs(os),
  ];

  const chain: string[] = [];
  for (const id of raw) {
    const mapped = resolvePackIdForOs(id, os);
    if (!chain.includes(mapped)) chain.push(mapped);
  }
  return chain;
}

/**
 * First installed pack from the chain. When nothing is installed the preferred pack is
 * returned so the setup step downloads the accelerated one rather than the fallback.
 */
export function selectInstalledPackId(
  chain: string[],
  isInstalled: (packId: string) => boolean
): { packId: string; usingFallback: boolean } {
  const preferred = chain[0];
  if (!preferred) throw new Error("Empty pack chain");
  for (const [index, id] of chain.entries()) {
    if (isInstalled(id)) return { packId: id, usingFallback: index > 0 };
  }
  return { packId: preferred, usingFallback: false };
}

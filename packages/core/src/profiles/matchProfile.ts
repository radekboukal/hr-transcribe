import type { HardwareInfo, HardwareProfile } from "../types.js";

function ramMatches(ramGb: number, rules?: { min?: number; max?: number }): boolean {
  if (!rules) return true;
  if (rules.min !== undefined && ramGb < rules.min) return false;
  if (rules.max !== undefined && ramGb > rules.max) return false;
  return true;
}

function scoreProfile(hw: HardwareInfo, profile: HardwareProfile): number {
  const m = profile.match;
  if (!m.os.includes(hw.os)) return -1;
  if (!m.arch.includes(hw.arch)) return -1;
  if (!ramMatches(hw.ramGb, m.ramGb)) return -1;
  if (m.gpuVendor && m.gpuVendor.length > 0 && !m.gpuVendor.includes(hw.gpu.vendor)) {
    return -1;
  }

  let score = 0;
  score += m.os.length === 1 ? 8 : 2;
  score += m.arch.length === 1 ? 8 : 2;
  if (m.gpuVendor?.length === 1) score += 16;
  else if (m.gpuVendor?.length) score += 4;
  if (m.ramGb?.min !== undefined || m.ramGb?.max !== undefined) {
    const min = m.ramGb.min ?? 0;
    const max = m.ramGb.max ?? 999;
    const width = max - min;
    score += Math.max(0, 32 - width);
  }
  return score;
}

function profileRamCeiling(profile: HardwareProfile): number {
  return profile.match.ramGb?.max ?? 999;
}

export function matchProfile(
  hw: HardwareInfo,
  profiles: HardwareProfile[],
  overrideId?: string
): HardwareProfile {
  if (overrideId) {
    const found = profiles.find((p) => p.id === overrideId);
    if (!found) throw new Error(`Unknown profile override: ${overrideId}`);
    return found;
  }

  const scored = profiles
    .map((p) => ({ p, score: scoreProfile(hw, p) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return profileRamCeiling(a.p) - profileRamCeiling(b.p);
    });

  if (scored.length === 0) {
    const cpuFallback = profiles.find((p) => p.id === "cpu-only-low-mem");
    if (cpuFallback) return cpuFallback;
    throw new Error("No matching hardware profile");
  }

  return scored[0]!.p;
}

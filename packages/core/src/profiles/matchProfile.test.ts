import { describe, expect, it } from "vitest";
import { matchProfile } from "./matchProfile.js";
import { loadProfiles } from "./loadProfiles.js";
import { profilesDir } from "../testPaths.js";

describe("matchProfile", () => {
  it("matches apple-silicon-16gb for M3-like HW", () => {
    const profiles = loadProfiles(profilesDir());
    const hw = {
      os: "darwin" as const,
      arch: "arm64" as const,
      ramGb: 16,
      gpu: { vendor: "apple" as const, name: "Apple M3" },
      accelerationsAvailable: ["metal", "cpu"] as const,
    };
    expect(matchProfile(hw, profiles).id).toBe("apple-silicon-16gb");
  });

  it("matches nvidia profile when GPU vendor is nvidia", () => {
    const profiles = loadProfiles(profilesDir());
    const hw = {
      os: "win32" as const,
      arch: "x64" as const,
      ramGb: 32,
      gpu: { vendor: "nvidia" as const, name: "RTX 4070" },
      accelerationsAvailable: ["cuda", "cpu"] as const,
    };
    expect(matchProfile(hw, profiles).id).toBe("nvidia-16gb-vram");
  });

  it("falls back to cpu-only-low-mem for unknown GPU on linux", () => {
    const profiles = loadProfiles(profilesDir());
    const hw = {
      os: "linux" as const,
      arch: "x64" as const,
      ramGb: 8,
      gpu: { vendor: "unknown" as const, name: "unknown" },
      accelerationsAvailable: ["cpu"] as const,
    };
    expect(matchProfile(hw, profiles).id).toBe("cpu-only-low-mem");
  });
});

import { describe, expect, it } from "vitest";
import {
  LONG_RECORDING_SEC,
  SHORT_RECORDING_SEC,
  normalizeWhisperDecodeMode,
  resolveWhisperDecodeProfiles,
  whisperDecodeArgs,
} from "./decodeProfiles.js";

describe("resolveWhisperDecodeProfiles", () => {
  it("smart mode picks quality for short recordings", () => {
    const profiles = resolveWhisperDecodeProfiles({
      mode: "smart",
      audioDurationSec: SHORT_RECORDING_SEC - 1,
    });
    expect(profiles[0]).toEqual({ temperature: 0, beamSize: 8, bestOf: 5 });
  });

  it("smart mode picks balanced between 10 and 25 minutes", () => {
    const profiles = resolveWhisperDecodeProfiles({
      mode: "smart",
      audioDurationSec: SHORT_RECORDING_SEC,
    });
    expect(profiles[0]).toEqual({ temperature: 0, beamSize: 5, bestOf: 2 });
  });

  it("smart mode picks fast for long recordings and caps retries at one", () => {
    const profiles = resolveWhisperDecodeProfiles({
      mode: "smart",
      audioDurationSec: LONG_RECORDING_SEC,
    });
    expect(profiles[0]).toEqual({ temperature: 0, beamSize: 3, bestOf: 1 });
    expect(profiles).toHaveLength(2);
  });

  it("retries escalate temperature", () => {
    const profiles = resolveWhisperDecodeProfiles({
      mode: "quality",
      audioDurationSec: 60,
    });
    expect(profiles.length).toBeGreaterThan(1);
    expect(profiles[1]!.temperature).toBeGreaterThan(profiles[0]!.temperature);
  });

  it("profile override applies to the first attempt only", () => {
    const profiles = resolveWhisperDecodeProfiles({
      mode: "balanced",
      audioDurationSec: 60,
      profileOverride: { beamSize: 3, bestOf: 1, temperature: 0.1 },
    });
    expect(profiles[0]).toEqual({ temperature: 0.1, beamSize: 3, bestOf: 1 });
    expect(profiles[1]!.temperature).toBe(0.4);
  });

  it("explicit modes ignore duration", () => {
    const fast = resolveWhisperDecodeProfiles({
      mode: "fast",
      audioDurationSec: 30,
    });
    expect(fast[0]!.beamSize).toBe(3);
  });

  it("falls back to smart for unknown input", () => {
    expect(normalizeWhisperDecodeMode("nonsense")).toBe("smart");
    expect(normalizeWhisperDecodeMode("fast")).toBe("fast");
  });
});

describe("whisperDecodeArgs", () => {
  it("emits whisper-cli long flags", () => {
    expect(whisperDecodeArgs({ temperature: 0.2, beamSize: 5, bestOf: 2 })).toEqual([
      "--beam-size",
      "5",
      "--best-of",
      "2",
      "--temperature",
      "0.2",
    ]);
  });
});

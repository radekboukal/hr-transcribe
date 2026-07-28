import { describe, expect, it } from "vitest";
import type { HardwareProfile } from "../types.js";
import {
  clampManualWhisperThreads,
  recommendWhisperThreads,
  resolveWhisperThreads,
  usableCpuThreads,
} from "./resolveWhisperThreads.js";

const baseProfile: HardwareProfile = {
  id: "test",
  match: { os: ["win32"], arch: ["x64"] },
  prefer: {
    acceleration: "cpu",
    packId: "p",
    modelId: "m",
    languageDefault: "cs",
  },
};

describe("resolveWhisperThreads", () => {
  const hw12 = { cpuLogicalCores: 12 };

  it("reserves one core for OS/Electron", () => {
    expect(usableCpuThreads(hw12)).toBe(11);
  });

  it("recommends capped threads for CPU profile", () => {
    expect(recommendWhisperThreads(hw12, "cpu")).toBe(11);
    expect(recommendWhisperThreads({ cpuLogicalCores: 24 }, "cpu")).toBe(16);
  });

  it("recommends lower cap for GPU profile", () => {
    expect(recommendWhisperThreads(hw12, "cuda")).toBe(8);
    expect(recommendWhisperThreads({ cpuLogicalCores: 6 }, "metal")).toBe(5);
  });

  it("uses user override when set", () => {
    expect(
      resolveWhisperThreads({
        hw: hw12,
        profile: baseProfile,
        userThreadsOverride: 4,
      })
    ).toBe(4);
  });

  it("clamps manual override", () => {
    expect(clampManualWhisperThreads(hw12, 99)).toBe(11);
    expect(clampManualWhisperThreads(hw12, 0)).toBe(1);
  });

  it("uses profile whisper.threads when no user override", () => {
    const profile: HardwareProfile = {
      ...baseProfile,
      whisper: { threads: 6, extraArgs: [] },
    };
    expect(
      resolveWhisperThreads({
        hw: hw12,
        profile,
        userThreadsOverride: null,
      })
    ).toBe(6);
  });

  it("user override wins over profile threads", () => {
    const profile: HardwareProfile = {
      ...baseProfile,
      whisper: { threads: 6, extraArgs: [] },
    };
    expect(
      resolveWhisperThreads({
        hw: hw12,
        profile,
        userThreadsOverride: 3,
      })
    ).toBe(3);
  });
});

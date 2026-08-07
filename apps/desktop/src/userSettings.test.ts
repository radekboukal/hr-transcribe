import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  mergeAppSettings,
  normalizeAppSettings,
  readAppSettings,
  writeAppSettings,
} from "./userSettings.js";

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "hr-settings-"));
}

describe("normalizeAppSettings", () => {
  it("applies the safe defaults for a fresh install", () => {
    expect(normalizeAppSettings({})).toMatchObject({
      whisperThreadsMode: "auto",
      speakerDiarizationEnabled: false,
      vadEnabled: true,
      decodeMode: "smart",
      audioNormalization: "loudnorm",
      retryOnWeakTranscript: true,
      localSummaryEnabled: false,
    });
  });

  it("treats VAD and retry as opt-out, not opt-in", () => {
    expect(normalizeAppSettings({ vadEnabled: false }).vadEnabled).toBe(false);
    expect(normalizeAppSettings({ retryOnWeakTranscript: false }).retryOnWeakTranscript).toBe(
      false
    );
  });

  it("falls back on invalid enum values", () => {
    const normalized = normalizeAppSettings({
      decodeMode: "turbo" as never,
      audioNormalization: "magic" as never,
    });
    expect(normalized.decodeMode).toBe("smart");
    expect(normalized.audioNormalization).toBe("loudnorm");
  });

  it("caps the vocabulary at the prompt budget", () => {
    const normalized = normalizeAppSettings({ whisperVocabulary: "x".repeat(5_000) });
    expect(normalized.whisperVocabulary!.length).toBeLessThanOrEqual(600);
  });

  it("drops the manual thread count in auto mode", () => {
    const normalized = normalizeAppSettings({
      whisperThreadsMode: "auto",
      whisperThreads: 8,
    });
    expect(normalized.whisperThreads).toBeUndefined();
  });
});

describe("mergeAppSettings", () => {
  it("keeps stored values for keys the UI did not send", () => {
    const current = normalizeAppSettings({
      vadEnabled: false,
      whisperVocabulary: "Nováková",
      decodeMode: "fast",
    });
    const merged = mergeAppSettings(current, { speakerDiarizationEnabled: true });
    expect(merged.vadEnabled).toBe(false);
    expect(merged.whisperVocabulary).toBe("Nováková");
    expect(merged.decodeMode).toBe("fast");
    expect(merged.speakerDiarizationEnabled).toBe(true);
  });

  it("allows turning a boolean off", () => {
    const current = normalizeAppSettings({ vadEnabled: true });
    expect(mergeAppSettings(current, { vadEnabled: false }).vadEnabled).toBe(false);
  });
});

describe("readAppSettings / writeAppSettings", () => {
  it("round-trips the new fields", () => {
    const dir = tmpDir();
    writeAppSettings(dir, {
      vadEnabled: false,
      decodeMode: "quality",
      whisperVocabulary: "Kubernetes, uuAiChat",
      audioNormalization: "speechnorm",
      retryOnWeakTranscript: false,
      localSummaryEnabled: true,
    });
    expect(readAppSettings(dir)).toMatchObject({
      vadEnabled: false,
      decodeMode: "quality",
      whisperVocabulary: "Kubernetes, uuAiChat",
      audioNormalization: "speechnorm",
      retryOnWeakTranscript: false,
      localSummaryEnabled: true,
    });
  });

  it("returns defaults for a missing or corrupt file", () => {
    const dir = tmpDir();
    expect(readAppSettings(dir).vadEnabled).toBe(true);
    fs.writeFileSync(path.join(dir, "settings.json"), "{ not json");
    expect(readAppSettings(dir).vadEnabled).toBe(true);
  });

  it("upgrades a settings file written before these options existed", () => {
    const dir = tmpDir();
    fs.writeFileSync(
      path.join(dir, "settings.json"),
      JSON.stringify({ whisperThreadsMode: "auto", speakerDiarizationEnabled: true })
    );
    const settings = readAppSettings(dir);
    expect(settings.speakerDiarizationEnabled).toBe(true);
    expect(settings.vadEnabled).toBe(true);
    expect(settings.decodeMode).toBe("smart");
  });
});

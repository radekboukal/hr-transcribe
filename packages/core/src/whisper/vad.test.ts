import { describe, expect, it } from "vitest";
import { DEFAULT_VAD_SETTINGS, normalizeVadSettings, whisperVadArgs } from "./vad.js";

describe("normalizeVadSettings", () => {
  it("returns defaults for missing input", () => {
    expect(normalizeVadSettings(null)).toEqual(DEFAULT_VAD_SETTINGS);
  });

  it("clamps out-of-range values", () => {
    const settings = normalizeVadSettings({
      threshold: 5,
      speechPadMs: -100,
      samplesOverlapSec: 9,
    });
    expect(settings.threshold).toBe(0.95);
    expect(settings.speechPadMs).toBe(0);
    expect(settings.samplesOverlapSec).toBe(1);
  });

  it("ignores non-numeric values", () => {
    const settings = normalizeVadSettings({
      threshold: Number.NaN,
    } as never);
    expect(settings.threshold).toBe(DEFAULT_VAD_SETTINGS.threshold);
  });
});

describe("whisperVadArgs", () => {
  it("emits whisper-cli VAD flags", () => {
    const args = whisperVadArgs("/models/silero.bin", DEFAULT_VAD_SETTINGS);
    expect(args.slice(0, 3)).toEqual(["--vad", "--vad-model", "/models/silero.bin"]);
    expect(args).toContain("--vad-threshold");
    expect(args).toContain("--vad-speech-pad-ms");
  });

  it("omits max speech duration unless set", () => {
    expect(whisperVadArgs("m", DEFAULT_VAD_SETTINGS)).not.toContain(
      "--vad-max-speech-duration-s"
    );
    const args = whisperVadArgs("m", {
      ...DEFAULT_VAD_SETTINGS,
      maxSpeechDurationSec: 30,
    });
    expect(args).toContain("--vad-max-speech-duration-s");
    expect(args[args.indexOf("--vad-max-speech-duration-s") + 1]).toBe("30");
  });
});

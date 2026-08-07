/**
 * Silero VAD for whisper.cpp (`--vad`). Speech detection runs before transcription and
 * removes silence, which is where whisper both wastes time and hallucinates.
 *
 * Defaults are tuned for conversational speech rather than whisper.cpp's own defaults:
 * a lower threshold keeps quiet answers, a longer silence window avoids fragmenting
 * natural pauses, and a wider pad protects word onsets.
 */

export const VAD_MODEL_ID = "model-vad-silero-v5";

export interface VadSettings {
  /** Speech probability above which a frame counts as speech (whisper.cpp default 0.5). */
  threshold: number;
  /** Segments shorter than this are discarded (whisper.cpp default 250). */
  minSpeechDurationMs: number;
  /** Silence must last this long to end a segment (whisper.cpp default 100). */
  minSilenceDurationMs: number;
  /** Padding added around each segment (whisper.cpp default 30). */
  speechPadMs: number;
  /** Overlap between consecutive segments, in seconds (whisper.cpp default 0.1). */
  samplesOverlapSec: number;
  /** Hard split for very long segments; null keeps whisper.cpp's unlimited default. */
  maxSpeechDurationSec: number | null;
}

export const DEFAULT_VAD_SETTINGS: VadSettings = {
  threshold: 0.45,
  minSpeechDurationMs: 150,
  minSilenceDurationMs: 300,
  speechPadMs: 200,
  samplesOverlapSec: 0.15,
  maxSpeechDurationSec: null,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function normalizeVadSettings(
  input: Partial<VadSettings> | null | undefined
): VadSettings {
  const d = DEFAULT_VAD_SETTINGS;
  if (!input) return { ...d };
  const num = (value: unknown, fallback: number): number =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;

  return {
    threshold: clamp(num(input.threshold, d.threshold), 0.05, 0.95),
    minSpeechDurationMs: clamp(
      Math.round(num(input.minSpeechDurationMs, d.minSpeechDurationMs)),
      0,
      5_000
    ),
    minSilenceDurationMs: clamp(
      Math.round(num(input.minSilenceDurationMs, d.minSilenceDurationMs)),
      0,
      10_000
    ),
    speechPadMs: clamp(Math.round(num(input.speechPadMs, d.speechPadMs)), 0, 2_000),
    samplesOverlapSec: clamp(num(input.samplesOverlapSec, d.samplesOverlapSec), 0, 1),
    maxSpeechDurationSec:
      input.maxSpeechDurationSec == null
        ? null
        : clamp(num(input.maxSpeechDurationSec, 30), 5, 600),
  };
}

export function whisperVadArgs(modelPath: string, settings: VadSettings): string[] {
  const args = [
    "--vad",
    "--vad-model",
    modelPath,
    "--vad-threshold",
    String(settings.threshold),
    "--vad-min-speech-duration-ms",
    String(settings.minSpeechDurationMs),
    "--vad-min-silence-duration-ms",
    String(settings.minSilenceDurationMs),
    "--vad-speech-pad-ms",
    String(settings.speechPadMs),
    "--vad-samples-overlap",
    String(settings.samplesOverlapSec),
  ];
  if (settings.maxSpeechDurationSec != null) {
    args.push("--vad-max-speech-duration-s", String(settings.maxSpeechDurationSec));
  }
  return args;
}

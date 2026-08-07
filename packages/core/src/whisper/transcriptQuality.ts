/**
 * Heuristics that catch a transcript whisper "produced" but which is not usable:
 * an empty run, a near-silent output over long audio, or a stuck decoder loop
 * repeating the same sentence. Thresholds are deliberately conservative — a false
 * positive costs a full re-run of the recording.
 */

export type TranscriptWeakness = "empty" | "too-short" | "repetitive";

export interface TranscriptQualityResult {
  weak: boolean;
  reason?: TranscriptWeakness;
  detail?: string;
  charsPerSecond: number | null;
  lineCount: number;
  distinctLineRatio: number;
  maxConsecutiveRepeats: number;
}

/** Below this audio length the character-rate check is meaningless. */
const MIN_DURATION_FOR_RATE_SEC = 120;

/** Czech conversational speech runs 10–16 chars/s; anything under this is not a transcript. */
const MIN_CHARS_PER_SECOND = 1.0;

const MIN_LINES_FOR_CONSECUTIVE_CHECK = 8;
const MAX_ALLOWED_CONSECUTIVE_REPEATS = 4;

const MIN_LINES_FOR_DISTINCT_CHECK = 12;
const MIN_DISTINCT_LINE_RATIO = 0.35;

const SPEAKER_PREFIX = /^\s*(speaker\s*\d+|mluvčí\s*\d+)\s*:\s*/i;
const TIMESTAMP_PREFIX = /^\s*\[[^\]]*\]\s*/;

function normalizeLine(line: string): string {
  return line
    .replace(TIMESTAMP_PREFIX, "")
    .replace(SPEAKER_PREFIX, "")
    .toLocaleLowerCase("cs")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function contentLines(transcript: string): string[] {
  return transcript
    .split(/\r?\n/)
    .map(normalizeLine)
    .filter((line) => line.length > 0);
}

function countMaxConsecutiveRepeats(lines: string[]): number {
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const line of lines) {
    if (line === previous) {
      run += 1;
    } else {
      run = 1;
      previous = line;
    }
    if (run > best) best = run;
  }
  return best;
}

export interface EvaluateTranscriptQualityInput {
  transcript: string;
  audioDurationSec?: number | null;
}

export function evaluateTranscriptQuality(
  input: EvaluateTranscriptQualityInput
): TranscriptQualityResult {
  const transcript = input.transcript.trim();
  const lines = contentLines(transcript);
  const distinct = new Set(lines);
  const distinctLineRatio = lines.length > 0 ? distinct.size / lines.length : 1;
  const maxConsecutiveRepeats = countMaxConsecutiveRepeats(lines);
  const durationSec = input.audioDurationSec ?? null;
  const charsPerSecond =
    durationSec != null && durationSec > 0 ? transcript.length / durationSec : null;

  const base = {
    charsPerSecond,
    lineCount: lines.length,
    distinctLineRatio,
    maxConsecutiveRepeats,
  };

  if (transcript.length === 0) {
    return { ...base, weak: true, reason: "empty", detail: "Přepis je prázdný." };
  }

  if (
    durationSec != null &&
    durationSec >= MIN_DURATION_FOR_RATE_SEC &&
    charsPerSecond != null &&
    charsPerSecond < MIN_CHARS_PER_SECOND
  ) {
    return {
      ...base,
      weak: true,
      reason: "too-short",
      detail: `Jen ${transcript.length} znaků na ${Math.round(durationSec)} s audia (${charsPerSecond.toFixed(2)} zn./s).`,
    };
  }

  if (
    lines.length >= MIN_LINES_FOR_CONSECUTIVE_CHECK &&
    maxConsecutiveRepeats > MAX_ALLOWED_CONSECUTIVE_REPEATS
  ) {
    return {
      ...base,
      weak: true,
      reason: "repetitive",
      detail: `Stejný řádek se opakuje ${maxConsecutiveRepeats}× za sebou.`,
    };
  }

  if (
    lines.length >= MIN_LINES_FOR_DISTINCT_CHECK &&
    distinctLineRatio < MIN_DISTINCT_LINE_RATIO
  ) {
    return {
      ...base,
      weak: true,
      reason: "repetitive",
      detail: `Jen ${distinct.size} různých řádků z ${lines.length}.`,
    };
  }

  return { ...base, weak: false };
}

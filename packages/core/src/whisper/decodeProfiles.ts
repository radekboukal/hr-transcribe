/**
 * Decode parameters for whisper.cpp (`--beam-size`, `--best-of`, `--temperature`).
 *
 * The list returned by {@link resolveWhisperDecodeProfiles} is ordered: the first entry
 * is used for the initial run, the remaining ones only when the transcript is evaluated
 * as weak (see `transcriptQuality`). Higher temperature on retry is whisper's own way of
 * breaking a stuck decoder loop.
 */

export type WhisperDecodeMode = "smart" | "quality" | "balanced" | "fast";

export interface WhisperDecodeParams {
  temperature: number;
  beamSize: number;
  bestOf: number;
}

export const DEFAULT_WHISPER_DECODE_MODE: WhisperDecodeMode = "smart";

/** Recordings at or above this length use the fast profile in `smart` mode. */
export const LONG_RECORDING_SEC = 25 * 60;

/** Recordings below this length can afford the quality profile in `smart` mode. */
export const SHORT_RECORDING_SEC = 10 * 60;

const QUALITY_PROFILES: readonly WhisperDecodeParams[] = [
  { temperature: 0, beamSize: 8, bestOf: 5 },
  { temperature: 0.2, beamSize: 8, bestOf: 3 },
  { temperature: 0.4, beamSize: 5, bestOf: 2 },
];

const BALANCED_PROFILES: readonly WhisperDecodeParams[] = [
  { temperature: 0, beamSize: 5, bestOf: 2 },
  { temperature: 0.4, beamSize: 5, bestOf: 2 },
];

const FAST_PROFILES: readonly WhisperDecodeParams[] = [
  { temperature: 0, beamSize: 3, bestOf: 1 },
  { temperature: 0.4, beamSize: 3, bestOf: 1 },
];

export const WHISPER_DECODE_MODES: ReadonlyArray<{
  id: WhisperDecodeMode;
  label: string;
  description: string;
}> = [
  {
    id: "smart",
    label: "Chytře (doporučeno)",
    description:
      "Podle délky nahrávky: do 10 min nejpřesnější profil, do 25 min vyvážený, delší rychlý.",
  },
  {
    id: "quality",
    label: "Nejpřesnější",
    description: "Beam 8 — nejpomalejší, nejvyšší přesnost bez ohledu na délku.",
  },
  {
    id: "balanced",
    label: "Vyvážený",
    description: "Beam 5 — rozumný kompromis mezi rychlostí a přesností.",
  },
  {
    id: "fast",
    label: "Rychlý",
    description: "Beam 3 — nejrychlejší, mírně horší přesnost u nezřetelné řeči.",
  },
];

export function normalizeWhisperDecodeMode(value: unknown): WhisperDecodeMode {
  return value === "quality" || value === "balanced" || value === "fast" || value === "smart"
    ? value
    : DEFAULT_WHISPER_DECODE_MODE;
}

function profilesForMode(
  mode: WhisperDecodeMode,
  audioDurationSec: number | null | undefined
): readonly WhisperDecodeParams[] {
  if (mode === "quality") return QUALITY_PROFILES;
  if (mode === "balanced") return BALANCED_PROFILES;
  if (mode === "fast") return FAST_PROFILES;

  const seconds = audioDurationSec ?? 0;
  if (seconds >= LONG_RECORDING_SEC) return FAST_PROFILES;
  if (seconds >= SHORT_RECORDING_SEC) return BALANCED_PROFILES;
  return QUALITY_PROFILES;
}

/**
 * Retrying a long recording costs as much as the original run, so cap the attempts.
 * Short recordings may walk the whole escalation chain.
 */
function maxAttemptsForDuration(audioDurationSec: number | null | undefined): number {
  return (audioDurationSec ?? 0) >= LONG_RECORDING_SEC ? 2 : 3;
}

export interface ResolveDecodeProfilesInput {
  mode: WhisperDecodeMode;
  audioDurationSec?: number | null;
  /** Per-profile override from `whisper.decode` in the hardware profile JSON. */
  profileOverride?: Partial<WhisperDecodeParams> | null;
}

/** Ordered attempts: index 0 is the initial run, later entries are retries. */
export function resolveWhisperDecodeProfiles(
  input: ResolveDecodeProfilesInput
): WhisperDecodeParams[] {
  const base = profilesForMode(input.mode, input.audioDurationSec);
  const limited = base.slice(0, maxAttemptsForDuration(input.audioDurationSec));
  const override = input.profileOverride;
  if (!override) return limited.map((p) => ({ ...p }));

  return limited.map((p, index) => ({
    // The override describes the preferred first attempt; retries keep their own escalation.
    temperature: index === 0 ? (override.temperature ?? p.temperature) : p.temperature,
    beamSize: override.beamSize ?? p.beamSize,
    bestOf: override.bestOf ?? p.bestOf,
  }));
}

export function whisperDecodeArgs(params: WhisperDecodeParams): string[] {
  return [
    "--beam-size",
    String(params.beamSize),
    "--best-of",
    String(params.bestOf),
    "--temperature",
    String(params.temperature),
  ];
}

export function describeDecodeParams(params: WhisperDecodeParams): string {
  return `beam ${params.beamSize} / best-of ${params.bestOf} / t ${params.temperature}`;
}

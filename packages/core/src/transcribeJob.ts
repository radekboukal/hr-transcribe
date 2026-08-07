import fs from "node:fs";
import path from "node:path";
import { assertValidAudioInput } from "./audio/audioInputValidation.js";
import { finalizeTranscriptBesideSource } from "./audio/finalizeTranscriptPath.js";
import { prependAiNoteToTranscript } from "./audio/prependAiNoteToTranscript.js";
import { getAudioDurationSeconds } from "./audio/getAudioDuration.js";
import { prepareAudioForWhisper } from "./audio/prepareAudioForWhisper.js";
import {
  DEFAULT_AUDIO_NORMALIZATION,
  type AudioNormalization,
} from "./audio/audioNormalization.js";
import { detectHardware } from "./hw/detectHardware.js";
import { resolveWhisperThreads } from "./hw/resolveWhisperThreads.js";
import { loadProfiles } from "./profiles/loadProfiles.js";
import { matchProfile } from "./profiles/matchProfile.js";
import { resolvePackChainForOs, selectInstalledPackId } from "./profiles/resolvePackId.js";
import { fillPrompt, loadPromptTemplate } from "./prompts.js";
import { throwIfAborted, TranscribeCancelledError, TranscriptionEmptyError } from "./errors.js";
import {
  isDiarizationSupportedForLanguage,
  resolveModelIdForTranscription,
  whisperExtraArgsWithDiarization,
} from "./speakerDiarization.js";
import {
  describeDecodeParams,
  resolveWhisperDecodeProfiles,
  type WhisperDecodeMode,
} from "./whisper/decodeProfiles.js";
import { buildWhisperInitialPrompt } from "./whisper/initialPrompt.js";
import { evaluateTranscriptQuality } from "./whisper/transcriptQuality.js";
import {
  DEFAULT_VAD_SETTINGS,
  VAD_MODEL_ID,
  normalizeVadSettings,
  type VadSettings,
} from "./whisper/vad.js";
import type {
  LanguageCode,
  TranscribeOptions,
  TranscribeProgress,
  TranscribeResult,
} from "./types.js";

export interface SttBackendLike {
  id: string;
  ensureReady(opts: TranscribeOptions): Promise<void>;
  transcribe(audioPath: string, opts: TranscribeOptions): Promise<TranscribeResult>;
}

export interface TranscribeJobAudioPreparation {
  /** Null disables preparation (ffmpeg not installed yet). */
  ffmpegPath: string | null;
  cacheDir: string;
  normalization?: AudioNormalization;
}

export interface RunTranscribeJobInput {
  audioPath: string;
  /** Původní nahrávka — přepis se uloží vedle ní (např. po konverzi z cache WAV). */
  transcriptAnchorPath?: string;
  language: LanguageCode;
  profileOverrideId?: string;
  /** Positive integer when user chose manual thread count; omit/null for automatic. */
  whisperThreadsOverride?: number | null;
  /** From app settings: whisper.cpp tinydiarize + Speaker N labels. */
  speakerDiarizationEnabled?: boolean;
  /** Silero VAD — trims silence before decoding. */
  vadEnabled?: boolean;
  vadSettings?: Partial<VadSettings> | null;
  /** Decode effort; `smart` picks by recording length. */
  decodeMode?: WhisperDecodeMode;
  /** Names and terminology injected into whisper's `--prompt`. */
  whisperVocabulary?: string | null;
  /** Transcode + loudness normalization before transcription. */
  audioPreparation?: TranscribeJobAudioPreparation;
  /** Re-run with escalated decode params when the transcript looks broken. */
  retryOnWeakTranscript?: boolean;
  userDataDir: string;
  profilesDir: string;
  promptsDir: string;
  backend: SttBackendLike;
  templateSection?: string;
  onProgress?: (progress: TranscribeProgress) => void;
  /** Diagnostics for the app log; not shown to the user. */
  onDiagnostic?: (message: string, extra?: Record<string, unknown>) => void;
  signal?: AbortSignal;
  /** Injected for tests; defaults to filesystem-based installation check. */
  isPackInstalled?: (packId: string) => boolean;
}

export interface RunTranscribeJobResult extends TranscribeResult {
  promptFilled: string;
  /** Number of whisper runs performed, including retries. */
  attempts: number;
  /** True when the audio was converted and normalized before transcription. */
  audioPrepared: boolean;
  /** Set when an accelerated pack was requested but a fallback pack was used. */
  packFallbackUsed: boolean;
}

function defaultIsPackInstalled(userDataDir: string): (packId: string) => boolean {
  return (packId) =>
    fs.existsSync(path.join(userDataDir, "runtime-packs", packId, ".installed"));
}

function isEmptyTranscriptError(err: unknown): boolean {
  return err instanceof TranscriptionEmptyError;
}

export async function runTranscribeJob(
  input: RunTranscribeJobInput
): Promise<RunTranscribeJobResult> {
  assertValidAudioInput(input.audioPath);

  const hw = await detectHardware();
  const profiles = loadProfiles(input.profilesDir);
  const profile = matchProfile(hw, profiles, input.profileOverrideId);

  const packChain = resolvePackChainForOs(profile, hw.os);
  const isPackInstalled = input.isPackInstalled ?? defaultIsPackInstalled(input.userDataDir);
  const { packId, usingFallback } = selectInstalledPackId(packChain, isPackInstalled);
  if (usingFallback) {
    input.onDiagnostic?.("Runtime pack fallback", {
      preferred: packChain[0],
      used: packId,
      acceleration: profile.prefer.acceleration,
    });
  }

  throwIfAborted(input.signal);

  input.onProgress?.({
    phase: "starting",
    percent: null,
    elapsedMs: 0,
    etaMs: null,
    message: "Připravuji přepis…",
  });

  const audioDurationSec = await getAudioDurationSeconds(input.audioPath);

  const prepared = input.audioPreparation
    ? await prepareAudioForWhisperSafely(input, audioDurationSec)
    : { audioPath: input.audioPath, converted: false, transcriptAnchorPath: undefined as string | undefined };

  throwIfAborted(input.signal);

  const whisperInputPath = prepared.audioPath;
  const anchorPath = input.transcriptAnchorPath?.trim() || prepared.transcriptAnchorPath;

  const threads = resolveWhisperThreads({
    hw,
    profile,
    userThreadsOverride: input.whisperThreadsOverride,
  });
  const speakerDiarization = input.speakerDiarizationEnabled === true;
  if (speakerDiarization && !isDiarizationSupportedForLanguage(input.language)) {
    input.onDiagnostic?.(
      "Diarizace na neanglické nahrávce — profilový model nahrazen anglickým model-small-en-tdrz",
      { language: input.language }
    );
  }
  const vadEnabled = input.vadEnabled !== false;
  const decodeAttempts = resolveWhisperDecodeProfiles({
    mode: input.decodeMode ?? "smart",
    audioDurationSec,
    profileOverride: profile.whisper?.decode ?? null,
  });
  const initialPrompt = buildWhisperInitialPrompt({
    language: input.language,
    vocabulary: input.whisperVocabulary,
  });

  const baseOpts = {
    language: input.language,
    packId,
    modelId: resolveModelIdForTranscription(profile.prefer.modelId, speakerDiarization),
    profileId: profile.id,
    userDataDir: input.userDataDir,
    threads,
    extraArgs: whisperExtraArgsWithDiarization(profile.whisper?.extraArgs, speakerDiarization),
    tinydiarize: speakerDiarization,
    initialPrompt,
    vad: vadEnabled
      ? {
          modelId: VAD_MODEL_ID,
          settings: normalizeVadSettings(input.vadSettings ?? DEFAULT_VAD_SETTINGS),
        }
      : null,
    audioDurationSec,
    onProgress: input.onProgress,
    signal: input.signal,
  } satisfies Omit<TranscribeOptions, "decode">;

  const allowRetry = input.retryOnWeakTranscript !== false;
  const maxAttempts = allowRetry ? decodeAttempts.length : 1;

  let result: TranscribeResult | null = null;
  let attempts = 0;
  let lastEmptyError: unknown = null;

  for (let index = 0; index < maxAttempts; index += 1) {
    const decode = decodeAttempts[index]!;
    const opts: TranscribeOptions = { ...baseOpts, decode };

    if (index > 0) {
      input.onProgress?.({
        phase: "retrying",
        percent: null,
        elapsedMs: 0,
        etaMs: null,
        message: `Přepis vypadá poškozeně — zkouším znovu (${describeDecodeParams(decode)})…`,
      });
    }

    await input.backend.ensureReady(opts);
    throwIfAborted(input.signal);

    attempts += 1;
    let attemptResult: TranscribeResult;
    try {
      attemptResult = await input.backend.transcribe(whisperInputPath, opts);
    } catch (err) {
      if (err instanceof TranscribeCancelledError) throw err;
      if (isEmptyTranscriptError(err) && index < maxAttempts - 1) {
        lastEmptyError = err;
        input.onDiagnostic?.("Prázdný přepis, zkouším další decode profil", {
          attempt: attempts,
          decode: describeDecodeParams(decode),
        });
        continue;
      }
      throw err;
    }

    const quality = evaluateTranscriptQuality({
      transcript: attemptResult.transcript,
      audioDurationSec,
    });

    if (!quality.weak) {
      result = attemptResult;
      break;
    }

    input.onDiagnostic?.("Slabý přepis", {
      attempt: attempts,
      reason: quality.reason,
      detail: quality.detail,
      charsPerSecond: quality.charsPerSecond,
      decode: describeDecodeParams(decode),
    });

    result = attemptResult;
    if (index === maxAttempts - 1) break;
  }

  if (!result) {
    throw (
      lastEmptyError ??
      new TranscriptionEmptyError(
        "TRANSCRIPTION_EMPTY: Přepis se nevytvořil — audio se nepodařilo zpracovat."
      )
    );
  }

  if (anchorPath) {
    const finalized = finalizeTranscriptBesideSource(anchorPath, {
      transcriptPath: result.transcriptPath,
      transcript: result.transcript,
    });
    result = { ...result, ...finalized };
  }

  const speechTranscript = result.transcript;
  const aiNote = input.templateSection?.trim();
  if (aiNote && result.transcriptPath) {
    const withNote = prependAiNoteToTranscript(speechTranscript, aiNote);
    fs.mkdirSync(path.dirname(result.transcriptPath), { recursive: true });
    fs.writeFileSync(result.transcriptPath, `${withNote}\n`, "utf8");
  }

  const template = loadPromptTemplate(input.promptsDir, input.language);
  const promptFilled = fillPrompt(template, {
    transcript: speechTranscript,
    templateSection: input.templateSection,
  });

  return {
    ...result,
    promptFilled,
    attempts,
    audioPrepared: prepared.converted,
    packFallbackUsed: usingFallback,
  };
}

/**
 * Audio preparation must never block a transcription that would otherwise work:
 * a missing or failing ffmpeg falls back to feeding whisper the original file.
 */
async function prepareAudioForWhisperSafely(
  input: RunTranscribeJobInput,
  audioDurationSec: number | null
): Promise<{
  audioPath: string;
  converted: boolean;
  transcriptAnchorPath?: string;
}> {
  const prep = input.audioPreparation!;
  try {
    const prepared = await prepareAudioForWhisper({
      audioPath: input.audioPath,
      cacheDir: prep.cacheDir,
      ffmpegPath: prep.ffmpegPath,
      normalization: prep.normalization ?? DEFAULT_AUDIO_NORMALIZATION,
      signal: input.signal,
      onNotice: (message) => {
        input.onProgress?.({
          phase: "preparing",
          percent: null,
          elapsedMs: 0,
          etaMs: null,
          message,
        });
      },
    });
    if (prepared.skipReason) {
      input.onDiagnostic?.("Příprava zvuku přeskočena", {
        reason: prepared.skipReason,
        audioDurationSec,
      });
    }
    return {
      audioPath: prepared.audioPath,
      converted: prepared.converted,
      transcriptAnchorPath: prepared.transcriptAnchorPath,
    };
  } catch (err) {
    if (err instanceof TranscribeCancelledError) throw err;
    input.onDiagnostic?.("Příprava zvuku selhala, používám původní soubor", {
      error: err instanceof Error ? err.message : String(err),
    });
    return { audioPath: input.audioPath, converted: false };
  }
}

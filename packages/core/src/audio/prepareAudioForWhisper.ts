import { isWhisperReadyWav, probeAudioInput } from "./probeAudioInput.js";
import { transcodeToWhisperWav } from "./transcodeForWhisper.js";
import {
  DEFAULT_AUDIO_NORMALIZATION,
  type AudioNormalization,
} from "./audioNormalization.js";

export type AudioPreparationSkipReason =
  | "ffmpeg-missing"
  | "already-prepared"
  | "transcode-failed";

export interface PreparedAudio {
  /** Path handed to the STT backend. */
  audioPath: string;
  /** Original recording — the transcript is written next to it. Set only when converted. */
  transcriptAnchorPath?: string;
  converted: boolean;
  normalization: AudioNormalization;
  skipReason?: AudioPreparationSkipReason;
  /** Populated when the conversion failed and the original is used instead. */
  warning?: string;
}

export interface PrepareAudioForWhisperInput {
  audioPath: string;
  cacheDir: string;
  /** Null when ffmpeg has not been downloaded yet. */
  ffmpegPath: string | null;
  normalization?: AudioNormalization;
  signal?: AbortSignal;
  onNotice?: (message: string) => void;
}

/**
 * Converts every recording to whisper's native 16 kHz mono WAV with loudness
 * normalization before transcription, rather than only after a failed run.
 * Conversion is cached, and a failure here is never fatal — the original file is
 * passed through so the previous behaviour still applies.
 */
export async function prepareAudioForWhisper(
  input: PrepareAudioForWhisperInput
): Promise<PreparedAudio> {
  const normalization = input.normalization ?? DEFAULT_AUDIO_NORMALIZATION;

  if (!input.ffmpegPath) {
    return {
      audioPath: input.audioPath,
      converted: false,
      normalization,
      skipReason: "ffmpeg-missing",
    };
  }

  if (normalization === "off") {
    const probe = await probeAudioInput(input.audioPath);
    if (isWhisperReadyWav(probe)) {
      return {
        audioPath: input.audioPath,
        converted: false,
        normalization,
        skipReason: "already-prepared",
      };
    }
  }

  input.onNotice?.("Připravuji zvuk (převod a vyrovnání hlasitosti)…");

  const wavPath = await transcodeToWhisperWav(
    input.audioPath,
    input.cacheDir,
    input.ffmpegPath,
    { normalization, signal: input.signal }
  );

  return {
    audioPath: wavPath,
    transcriptAnchorPath: input.audioPath,
    converted: true,
    normalization,
  };
}

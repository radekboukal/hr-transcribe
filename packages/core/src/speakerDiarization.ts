import type { LanguageCode } from "./types.js";

/** Side-loaded ggml model with tinydiarize weights (see whisper.cpp `-tdrz`). */
export const SPEAKER_DIARIZATION_MODEL_ID = "model-small-en-tdrz";

export const TINYDIARIZE_WHISPER_FLAG = "-tdrz";

/**
 * `model-small-en-tdrz` carries `small.en` weights, so enabling diarization replaces the
 * profile's multilingual model with an English-only one. On a Czech recording that does not
 * degrade gracefully — whisper transcribes Czech speech as if it were English.
 */
export const SPEAKER_DIARIZATION_LANGUAGES: readonly LanguageCode[] = ["en"];

export function isDiarizationSupportedForLanguage(language: LanguageCode): boolean {
  return SPEAKER_DIARIZATION_LANGUAGES.includes(language);
}

export function resolveModelIdForTranscription(
  profileModelId: string,
  speakerDiarizationEnabled: boolean
): string {
  return speakerDiarizationEnabled ? SPEAKER_DIARIZATION_MODEL_ID : profileModelId;
}

export function whisperExtraArgsWithDiarization(
  profileExtraArgs: string[] | undefined,
  speakerDiarizationEnabled: boolean
): string[] {
  const args = [...(profileExtraArgs ?? [])];
  if (speakerDiarizationEnabled && !args.includes(TINYDIARIZE_WHISPER_FLAG)) {
    args.push(TINYDIARIZE_WHISPER_FLAG);
  }
  return args;
}

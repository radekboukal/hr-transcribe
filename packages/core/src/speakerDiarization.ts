/** Side-loaded ggml model with tinydiarize weights (see whisper.cpp `-tdrz`). */
export const SPEAKER_DIARIZATION_MODEL_ID = "model-small-en-tdrz";

export const TINYDIARIZE_WHISPER_FLAG = "-tdrz";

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

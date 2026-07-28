export * from "./types.js";
export {
  TranscribeCancelledError,
  TranscriptionEmptyError,
  isTranscriptionEmptyError,
  throwIfAborted,
} from "./errors.js";
export { loadProfiles } from "./profiles/loadProfiles.js";
export { matchProfile } from "./profiles/matchProfile.js";
export { resolvePackIdForOs } from "./profiles/resolvePackId.js";
export { detectHardware } from "./hw/detectHardware.js";
export {
  clampManualWhisperThreads,
  recommendWhisperThreads,
  resolveWhisperThreads,
  usableCpuThreads,
  type ResolveWhisperThreadsInput,
} from "./hw/resolveWhisperThreads.js";
export { fillPrompt, loadPromptTemplate } from "./prompts.js";
export { runTranscribeJob, type SttBackendLike, type RunTranscribeJobInput } from "./transcribeJob.js";
export {
  SPEAKER_DIARIZATION_MODEL_ID,
  TINYDIARIZE_WHISPER_FLAG,
  resolveModelIdForTranscription,
  whisperExtraArgsWithDiarization,
} from "./speakerDiarization.js";
export { resolveTranscribeArtifacts, type ResolvedArtifacts } from "./readiness.js";
export { getAudioDurationSeconds } from "./audio/getAudioDuration.js";
export {
  SUPPORTED_AUDIO_EXTENSIONS,
  formatSupportedAudioExtensionsList,
  getAudioFileExtension,
  validateAudioInputSync,
  validateAudioInputAsync,
  assertValidAudioInput,
  type AudioInputValidationResult,
  type AudioInputValidationAsyncResult,
  type SupportedAudioExtension,
} from "./audio/audioInputValidation.js";
export { probeAudioInput, type AudioProbeResult } from "./audio/probeAudioInput.js";
export { resolveFfmpegPackIdForOs } from "./audio/resolveFfmpegPackId.js";
export {
  findFfmpegBinaryInPackDir,
  resolveFfmpegBinaryPath,
  transcodeToWhisperWav,
} from "./audio/transcodeForWhisper.js";
export {
  finalizeTranscriptBesideSource,
  transcriptPathBesideAudio,
  type FinalizeTranscriptInput,
  type FinalizeTranscriptResult,
} from "./audio/finalizeTranscriptPath.js";

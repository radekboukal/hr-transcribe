export * from "./types.js";
export {
  TranscribeCancelledError,
  TranscriptionEmptyError,
  isTranscriptionEmptyError,
  throwIfAborted,
} from "./errors.js";
export { loadProfiles } from "./profiles/loadProfiles.js";
export { matchProfile } from "./profiles/matchProfile.js";
export {
  cpuPackIdForOs,
  resolvePackChainForOs,
  resolvePackIdForOs,
  selectInstalledPackId,
} from "./profiles/resolvePackId.js";
export { detectHardware } from "./hw/detectHardware.js";
export {
  clampManualWhisperThreads,
  recommendWhisperThreads,
  resolveWhisperThreads,
  usableCpuThreads,
  type ResolveWhisperThreadsInput,
} from "./hw/resolveWhisperThreads.js";
export { fillPrompt, loadPromptTemplate } from "./prompts.js";
export {
  runTranscribeJob,
  type SttBackendLike,
  type RunTranscribeJobInput,
  type RunTranscribeJobResult,
  type TranscribeJobAudioPreparation,
} from "./transcribeJob.js";
export {
  DEFAULT_WHISPER_DECODE_MODE,
  LONG_RECORDING_SEC,
  SHORT_RECORDING_SEC,
  WHISPER_DECODE_MODES,
  describeDecodeParams,
  normalizeWhisperDecodeMode,
  resolveWhisperDecodeProfiles,
  whisperDecodeArgs,
  type WhisperDecodeMode,
  type WhisperDecodeParams,
} from "./whisper/decodeProfiles.js";
export {
  DEFAULT_WHISPER_PROMPT_CS,
  DEFAULT_WHISPER_PROMPT_EN,
  MAX_WHISPER_PROMPT_CHARS,
  buildWhisperInitialPrompt,
  defaultWhisperPrompt,
  normalizeVocabularyTerms,
  whisperInitialPromptArgs,
} from "./whisper/initialPrompt.js";
export {
  DEFAULT_VAD_SETTINGS,
  VAD_MODEL_ID,
  normalizeVadSettings,
  whisperVadArgs,
  type VadSettings,
} from "./whisper/vad.js";
export {
  evaluateTranscriptQuality,
  type TranscriptQualityResult,
  type TranscriptWeakness,
} from "./whisper/transcriptQuality.js";
export {
  SPEAKER_DIARIZATION_LANGUAGES,
  SPEAKER_DIARIZATION_MODEL_ID,
  TINYDIARIZE_WHISPER_FLAG,
  isDiarizationSupportedForLanguage,
  resolveModelIdForTranscription,
  whisperExtraArgsWithDiarization,
} from "./speakerDiarization.js";
export {
  resolveTranscribeArtifacts,
  type ResolvedArtifacts,
  type ResolveTranscribeArtifactsInput,
} from "./readiness.js";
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
export {
  isWhisperReadyWav,
  probeAudioInput,
  type AudioProbeResult,
} from "./audio/probeAudioInput.js";
export { resolveFfmpegPackIdForOs } from "./audio/resolveFfmpegPackId.js";
export {
  findFfmpegBinaryInPackDir,
  resolveFfmpegBinaryPath,
  transcodeToWhisperWav,
  type TranscodeToWhisperWavOptions,
} from "./audio/transcodeForWhisper.js";
export {
  AUDIO_NORMALIZATION_OPTIONS,
  DEFAULT_AUDIO_NORMALIZATION,
  audioNormalizationFilter,
  normalizeAudioNormalization,
  type AudioNormalization,
} from "./audio/audioNormalization.js";
export {
  prepareAudioForWhisper,
  type PreparedAudio,
  type PrepareAudioForWhisperInput,
  type AudioPreparationSkipReason,
} from "./audio/prepareAudioForWhisper.js";
export {
  finalizeTranscriptBesideSource,
  transcriptPathBesideAudio,
  type FinalizeTranscriptInput,
  type FinalizeTranscriptResult,
} from "./audio/finalizeTranscriptPath.js";
export {
  TranscriptionQueue,
  isFinishedStatus,
  type AddQueueItemInput,
  type QueueItem,
  type QueueItemStatus,
  type QueueSnapshot,
} from "./queue/transcriptionQueue.js";
export {
  LlamaCppSummarizer,
  findLlamaBinaryInPackDir,
  type LlamaCppSummarizerOptions,
  type LocalSummaryProgress,
  type SummarizeInput,
  type SummarizeResult,
} from "./llm/LlamaCppSummarizer.js";
export {
  MAX_LOCAL_SUMMARY_TRANSCRIPT_CHARS,
  buildLocalSummaryPrompt,
  localSummaryInstructions,
  type BuildLocalSummaryPromptInput,
  type LocalSummaryPrompt,
} from "./llm/localSummaryPrompt.js";
export {
  LOCAL_SUMMARY_MODEL_ID,
  MIN_RAM_GB_FOR_LOCAL_SUMMARY,
  isLocalSummarySupported,
  llamaBinaryNames,
  resolveLlamaPackChain,
} from "./llm/resolveLlamaPackId.js";

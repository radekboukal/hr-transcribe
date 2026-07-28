import fs from "node:fs";
import path from "node:path";
import { assertValidAudioInput } from "./audio/audioInputValidation.js";
import { finalizeTranscriptBesideSource } from "./audio/finalizeTranscriptPath.js";
import { prependAiNoteToTranscript } from "./audio/prependAiNoteToTranscript.js";
import { getAudioDurationSeconds } from "./audio/getAudioDuration.js";
import { detectHardware } from "./hw/detectHardware.js";
import { resolveWhisperThreads } from "./hw/resolveWhisperThreads.js";
import { loadProfiles } from "./profiles/loadProfiles.js";
import { matchProfile } from "./profiles/matchProfile.js";
import { resolvePackIdForOs } from "./profiles/resolvePackId.js";
import { fillPrompt, loadPromptTemplate } from "./prompts.js";
import { throwIfAborted } from "./errors.js";
import {
  resolveModelIdForTranscription,
  whisperExtraArgsWithDiarization,
} from "./speakerDiarization.js";
import type { LanguageCode, TranscribeProgress, TranscribeResult } from "./types.js";

export interface SttBackendLike {
  id: string;
  ensureReady(opts: {
    language: LanguageCode;
    packId: string;
    modelId: string;
    profileId: string;
    userDataDir: string;
    threads?: number | null;
    extraArgs?: string[];
    tinydiarize?: boolean;
    audioDurationSec?: number | null;
    onProgress?: (progress: TranscribeProgress) => void;
    signal?: AbortSignal;
  }): Promise<void>;
  transcribe(
    audioPath: string,
    opts: {
      language: LanguageCode;
      packId: string;
      modelId: string;
      profileId: string;
      userDataDir: string;
      threads?: number | null;
      extraArgs?: string[];
      tinydiarize?: boolean;
      audioDurationSec?: number | null;
      onProgress?: (progress: TranscribeProgress) => void;
      signal?: AbortSignal;
    }
  ): Promise<TranscribeResult>;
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
  userDataDir: string;
  profilesDir: string;
  promptsDir: string;
  backend: SttBackendLike;
  templateSection?: string;
  onProgress?: (progress: TranscribeProgress) => void;
  signal?: AbortSignal;
}

export async function runTranscribeJob(
  input: RunTranscribeJobInput
): Promise<TranscribeResult & { promptFilled: string }> {
  assertValidAudioInput(input.audioPath);

  const hw = await detectHardware();
  const profiles = loadProfiles(input.profilesDir);
  const profile = matchProfile(hw, profiles, input.profileOverrideId);
  const packId = resolvePackIdForOs(profile.prefer.packId, hw.os);
  const audioDurationSec = await getAudioDurationSeconds(input.audioPath);
  const threads = resolveWhisperThreads({
    hw,
    profile,
    userThreadsOverride: input.whisperThreadsOverride,
  });
  const speakerDiarization = input.speakerDiarizationEnabled === true;
  const opts = {
    language: input.language,
    packId,
    modelId: resolveModelIdForTranscription(profile.prefer.modelId, speakerDiarization),
    profileId: profile.id,
    userDataDir: input.userDataDir,
    threads,
    extraArgs: whisperExtraArgsWithDiarization(profile.whisper?.extraArgs, speakerDiarization),
    tinydiarize: speakerDiarization,
    audioDurationSec,
    onProgress: input.onProgress,
    signal: input.signal,
  };

  throwIfAborted(input.signal);

  input.onProgress?.({
    phase: "starting",
    percent: null,
    elapsedMs: 0,
    etaMs: null,
    message: "Připravuji přepis…",
  });

  await input.backend.ensureReady(opts);
  throwIfAborted(input.signal);
  let result = await input.backend.transcribe(input.audioPath, opts);

  if (input.transcriptAnchorPath?.trim()) {
    const finalized = finalizeTranscriptBesideSource(input.transcriptAnchorPath.trim(), {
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

  return { ...result, promptFilled };
}

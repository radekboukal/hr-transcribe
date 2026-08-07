import { resolveFfmpegPackIdForOs } from "./audio/resolveFfmpegPackId.js";
import { detectHardware } from "./hw/detectHardware.js";
import { loadProfiles } from "./profiles/loadProfiles.js";
import { matchProfile } from "./profiles/matchProfile.js";
import { resolvePackChainForOs, selectInstalledPackId } from "./profiles/resolvePackId.js";
import { resolveModelIdForTranscription } from "./speakerDiarization.js";
import { VAD_MODEL_ID } from "./whisper/vad.js";

export interface ResolvedArtifacts {
  profileId: string;
  acceleration: string;
  packId: string;
  /** Ordered pack candidates; index 0 is the accelerated preference. */
  packChain: string[];
  /** True when `packId` is not the profile's preferred pack. */
  packFallbackUsed: boolean;
  modelId: string;
  ffmpegPackId: string;
  /** Null when VAD is disabled in settings. */
  vadModelId: string | null;
}

export interface ResolveTranscribeArtifactsInput {
  profilesDir: string;
  profileOverrideId?: string;
  speakerDiarizationEnabled?: boolean;
  vadEnabled?: boolean;
  /** Drives the accelerated → CPU pack fallback; defaults to "nothing installed". */
  isPackInstalled?: (packId: string) => boolean;
}

export async function resolveTranscribeArtifacts(
  input: ResolveTranscribeArtifactsInput
): Promise<ResolvedArtifacts> {
  const hw = await detectHardware();
  const profiles = loadProfiles(input.profilesDir);
  const profile = matchProfile(hw, profiles, input.profileOverrideId);
  const diarize = input.speakerDiarizationEnabled === true;

  const packChain = resolvePackChainForOs(profile, hw.os);
  const { packId, usingFallback } = selectInstalledPackId(
    packChain,
    input.isPackInstalled ?? (() => false)
  );

  return {
    profileId: profile.id,
    acceleration: profile.prefer.acceleration,
    packId,
    packChain,
    packFallbackUsed: usingFallback,
    modelId: resolveModelIdForTranscription(profile.prefer.modelId, diarize),
    ffmpegPackId: resolveFfmpegPackIdForOs(hw.os),
    vadModelId: input.vadEnabled === false ? null : VAD_MODEL_ID,
  };
}

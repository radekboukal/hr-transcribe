import { resolveFfmpegPackIdForOs } from "./audio/resolveFfmpegPackId.js";
import { detectHardware } from "./hw/detectHardware.js";
import { loadProfiles } from "./profiles/loadProfiles.js";
import { matchProfile } from "./profiles/matchProfile.js";
import { resolvePackIdForOs } from "./profiles/resolvePackId.js";
import { resolveModelIdForTranscription } from "./speakerDiarization.js";

export interface ResolvedArtifacts {
  profileId: string;
  packId: string;
  modelId: string;
  ffmpegPackId: string;
}

export async function resolveTranscribeArtifacts(input: {
  profilesDir: string;
  profileOverrideId?: string;
  speakerDiarizationEnabled?: boolean;
}): Promise<ResolvedArtifacts> {
  const hw = await detectHardware();
  const profiles = loadProfiles(input.profilesDir);
  const profile = matchProfile(hw, profiles, input.profileOverrideId);
  const diarize = input.speakerDiarizationEnabled === true;
  return {
    profileId: profile.id,
    packId: resolvePackIdForOs(profile.prefer.packId, hw.os),
    modelId: resolveModelIdForTranscription(profile.prefer.modelId, diarize),
    ffmpegPackId: resolveFfmpegPackIdForOs(hw.os),
  };
}

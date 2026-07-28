import { describe, expect, it } from "vitest";
import {
  resolveModelIdForTranscription,
  whisperExtraArgsWithDiarization,
} from "./speakerDiarization.js";

describe("speakerDiarization", () => {
  it("switches model when diarization enabled", () => {
    expect(resolveModelIdForTranscription("model-medium", true)).toBe("model-small-en-tdrz");
    expect(resolveModelIdForTranscription("model-medium", false)).toBe("model-medium");
  });

  it("adds -tdrz once", () => {
    expect(whisperExtraArgsWithDiarization([], true)).toEqual(["-tdrz"]);
    expect(whisperExtraArgsWithDiarization(["-tdrz"], true)).toEqual(["-tdrz"]);
    expect(whisperExtraArgsWithDiarization(["-pp"], false)).toEqual(["-pp"]);
  });
});

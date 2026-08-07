import { describe, expect, it } from "vitest";
import {
  isDiarizationSupportedForLanguage,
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

  it("is supported for English only, because the tdrz model carries small.en weights", () => {
    expect(isDiarizationSupportedForLanguage("en")).toBe(true);
    expect(isDiarizationSupportedForLanguage("cs")).toBe(false);
  });
});

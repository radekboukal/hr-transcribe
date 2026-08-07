import { describe, expect, it } from "vitest";
import {
  DEFAULT_WHISPER_PROMPT_CS,
  MAX_WHISPER_PROMPT_CHARS,
  buildWhisperInitialPrompt,
  normalizeVocabularyTerms,
  whisperInitialPromptArgs,
} from "./initialPrompt.js";

describe("normalizeVocabularyTerms", () => {
  it("splits on commas, semicolons and newlines", () => {
    expect(normalizeVocabularyTerms("Nováková, Kubernetes; uuAiChat\nnáborář")).toEqual([
      "Nováková",
      "Kubernetes",
      "uuAiChat",
      "náborář",
    ]);
  });

  it("dedupes case-insensitively and collapses whitespace", () => {
    expect(normalizeVocabularyTerms("Praha, praha,  Brno   město ")).toEqual([
      "Praha",
      "Brno město",
    ]);
  });

  it("returns empty for blank input", () => {
    expect(normalizeVocabularyTerms("  ,, ;\n")).toEqual([]);
    expect(normalizeVocabularyTerms(undefined)).toEqual([]);
  });
});

describe("buildWhisperInitialPrompt", () => {
  it("uses the domain prompt when no vocabulary is set", () => {
    expect(buildWhisperInitialPrompt({ language: "cs" })).toBe(DEFAULT_WHISPER_PROMPT_CS);
  });

  it("appends vocabulary after the domain prompt", () => {
    const prompt = buildWhisperInitialPrompt({
      language: "cs",
      vocabulary: "Nováková, uuAiChat",
    });
    expect(prompt.startsWith(DEFAULT_WHISPER_PROMPT_CS)).toBe(true);
    expect(prompt).toContain("Nováková, uuAiChat");
  });

  it("never exceeds the prompt budget", () => {
    const prompt = buildWhisperInitialPrompt({
      language: "cs",
      vocabulary: Array.from({ length: 300 }, (_, i) => `Jmeno${i}`).join(", "),
    });
    expect(prompt.length).toBeLessThanOrEqual(MAX_WHISPER_PROMPT_CHARS);
  });

  it("keeps vocabulary when the combined text overflows", () => {
    const prompt = buildWhisperInitialPrompt({
      language: "cs",
      vocabulary: Array.from({ length: 300 }, (_, i) => `Jmeno${i}`).join(", "),
    });
    expect(prompt).toContain("Jmeno0");
  });

  it("truncates at term boundaries, not mid-word", () => {
    const prompt = buildWhisperInitialPrompt({
      language: "cs",
      basePromptOverride: "Krátký prompt.",
      vocabulary: Array.from({ length: 200 }, (_, i) => `Alfa${i}`).join(", "),
    });
    const terms = prompt.replace("Krátký prompt. ", "").split(", ");
    for (const term of terms) {
      expect(term).toMatch(/^Alfa\d+$/);
    }
  });

  it("honours a base prompt override", () => {
    expect(
      buildWhisperInitialPrompt({ language: "cs", basePromptOverride: "Vlastní." })
    ).toBe("Vlastní.");
  });
});

describe("whisperInitialPromptArgs", () => {
  it("emits --prompt for non-empty text", () => {
    expect(whisperInitialPromptArgs("ahoj")).toEqual(["--prompt", "ahoj"]);
  });

  it("emits nothing for blank text", () => {
    expect(whisperInitialPromptArgs("   ")).toEqual([]);
  });
});

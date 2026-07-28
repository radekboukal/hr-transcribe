import { describe, expect, it } from "vitest";
import { prependAiNoteToTranscript } from "./prependAiNoteToTranscript.js";

describe("prependAiNoteToTranscript", () => {
  it("returns speech when note is empty", () => {
    expect(prependAiNoteToTranscript("  text  ", "  ")).toBe("text");
  });

  it("returns note when speech is empty", () => {
    expect(prependAiNoteToTranscript("  ", "Kontext")).toBe("Kontext");
  });

  it("prepends note with blank line before speech", () => {
    expect(prependAiNoteToTranscript("Ahoj", "Jan Novák, role dev")).toBe(
      "Jan Novák, role dev\n\nAhoj"
    );
  });
});

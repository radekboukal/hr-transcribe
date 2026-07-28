import { describe, expect, it } from "vitest";
import { formatTinyDiarizeTranscript } from "./formatTinyDiarizeTranscript.js";

describe("formatTinyDiarizeTranscript", () => {
  it("formats JSON segments with speaker_turn_next", () => {
    const out = formatTinyDiarizeTranscript({
      rawText: "",
      jsonSegments: [
        { text: "Dobrý den.", speaker_turn_next: true },
        { text: "Dobrý den, těší mě.", speaker_turn_next: true },
        { text: "Začneme?", speaker_turn_next: false },
      ],
    });
    expect(out).toBe(
      "Speaker 1: Dobrý den.\n\nSpeaker 2: Dobrý den, těší mě.\n\nSpeaker 3: Začneme?"
    );
  });

  it("formats raw txt with timestamps and SPEAKER_TURN", () => {
    const raw = `[00:00:00.000 --> 00:00:02.000]   Ahoj. [SPEAKER_TURN]
[00:00:02.000 --> 00:00:04.000]   Nazdar. [SPEAKER_TURN]`;
    const out = formatTinyDiarizeTranscript({ rawText: raw });
    expect(out).toBe("Speaker 1: Ahoj.\n\nSpeaker 2: Nazdar.");
  });
});

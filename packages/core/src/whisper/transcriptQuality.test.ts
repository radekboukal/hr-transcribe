import { describe, expect, it } from "vitest";
import { evaluateTranscriptQuality } from "./transcriptQuality.js";

function repeatLine(line: string, times: number): string {
  return Array.from({ length: times }, () => line).join("\n");
}

describe("evaluateTranscriptQuality", () => {
  it("flags an empty transcript", () => {
    const result = evaluateTranscriptQuality({ transcript: "   ", audioDurationSec: 600 });
    expect(result.weak).toBe(true);
    expect(result.reason).toBe("empty");
  });

  it("flags near-silent output over long audio", () => {
    const result = evaluateTranscriptQuality({
      transcript: "Dobrý den.",
      audioDurationSec: 1800,
    });
    expect(result.weak).toBe(true);
    expect(result.reason).toBe("too-short");
  });

  it("does not apply the rate check to short audio", () => {
    const result = evaluateTranscriptQuality({
      transcript: "Ano.",
      audioDurationSec: 30,
    });
    expect(result.weak).toBe(false);
  });

  it("flags a stuck decoder loop that produces plenty of characters", () => {
    // 200 repeats over 30 min is ~3 chars/s, so the rate check passes and only the
    // repetition heuristic can catch it.
    const result = evaluateTranscriptQuality({
      transcript: repeatLine("Titulky vytvořil někdo jiný.", 200),
      audioDurationSec: 1800,
    });
    expect(result.weak).toBe(true);
    expect(result.reason).toBe("repetitive");
    expect(result.charsPerSecond).toBeGreaterThan(1);
  });

  it("ignores speaker prefixes when detecting repeats", () => {
    const lines = Array.from(
      { length: 10 },
      (_, i) => `Speaker ${(i % 2) + 1}: pořád to samé`
    ).join("\n");
    const result = evaluateTranscriptQuality({ transcript: lines, audioDurationSec: 60 });
    expect(result.weak).toBe(true);
    expect(result.reason).toBe("repetitive");
  });

  it("accepts a normal interview transcript", () => {
    const transcript = Array.from(
      { length: 40 },
      (_, i) =>
        `Mluvčí ${(i % 2) + 1}: Tohle je věta číslo ${i} o zkušenostech uchazeče s projektem.`
    ).join("\n");
    const result = evaluateTranscriptQuality({ transcript, audioDurationSec: 300 });
    expect(result.weak).toBe(false);
    expect(result.distinctLineRatio).toBe(1);
  });

  it("tolerates a few repeated short answers", () => {
    const transcript = [
      "Dobrý den, můžete se představit?",
      "Jmenuji se Jana Nováková a pracuji jako vývojářka.",
      "Ano.",
      "A jaké máte zkušenosti s Kubernetes?",
      "Ano.",
      "Ano.",
      "Konkrétně jsem spravovala clustery pro tři produkční služby.",
      "Rozumím, děkuji za odpověď.",
    ].join("\n");
    const result = evaluateTranscriptQuality({ transcript, audioDurationSec: 120 });
    expect(result.weak).toBe(false);
  });
});

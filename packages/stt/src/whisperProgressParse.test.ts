import { describe, expect, it } from "vitest";
import {
  parsePercentFromLine,
  parseSegmentEndSeconds,
  percentFromProcessedAudio,
} from "./whisperProgressParse.js";

describe("whisperProgressParse", () => {
  it("parses percent from stderr", () => {
    expect(parsePercentFromLine("progress: 42%")).toBe(42);
  });

  it("parses segment end timestamp", () => {
    expect(parseSegmentEndSeconds("[00:00:01.000 --> 00:01:30.500] text")).toBeCloseTo(90.5, 1);
  });

  it("computes percent from processed audio", () => {
    expect(percentFromProcessedAudio(45, 90)).toBe(50);
  });
});

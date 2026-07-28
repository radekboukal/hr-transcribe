import { describe, expect, it } from "vitest";
import {
  TranscribeCancelledError,
  TranscriptionEmptyError,
  isTranscriptionEmptyError,
  throwIfAborted,
} from "./errors.js";

describe("TranscribeCancelledError", () => {
  it("throwIfAborted throws when signal is aborted", () => {
    const controller = new AbortController();
    controller.abort();
    expect(() => throwIfAborted(controller.signal)).toThrow(TranscribeCancelledError);
  });

  it("throwIfAborted is noop when signal is active", () => {
    const controller = new AbortController();
    expect(() => throwIfAborted(controller.signal)).not.toThrow();
  });

  it("isTranscriptionEmptyError detects empty transcription", () => {
    expect(isTranscriptionEmptyError(new TranscriptionEmptyError())).toBe(true);
    expect(isTranscriptionEmptyError(new Error("TRANSCRIPTION_EMPTY: x"))).toBe(true);
    expect(isTranscriptionEmptyError(new Error("other"))).toBe(false);
  });
});

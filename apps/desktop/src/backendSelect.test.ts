import { describe, expect, it } from "vitest";
import { selectSttBackendMode } from "./backendSelect.js";

describe("selectSttBackendMode", () => {
  it("uses mock in dev without env", () => {
    expect(selectSttBackendMode({ isPackaged: false, useWhisperEnv: false })).toBe("mock");
  });

  it("uses whisper when packaged", () => {
    expect(selectSttBackendMode({ isPackaged: true, useWhisperEnv: false })).toBe("whisper");
  });

  it("uses whisper when HR_TRANSCRIBE_USE_WHISPER=1 in dev", () => {
    expect(selectSttBackendMode({ isPackaged: false, useWhisperEnv: true })).toBe("whisper");
  });
});

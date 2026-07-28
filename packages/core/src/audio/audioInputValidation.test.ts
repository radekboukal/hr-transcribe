import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  formatSupportedAudioExtensionsList,
  getAudioFileExtension,
  validateAudioInputSync,
} from "./audioInputValidation.js";

describe("audioInputValidation", () => {
  it("lists supported extensions", () => {
    expect(formatSupportedAudioExtensionsList()).toContain("wav");
    expect(formatSupportedAudioExtensionsList()).toContain("m4a");
    expect(formatSupportedAudioExtensionsList()).toContain("aac");
  });

  it("parses extension", () => {
    expect(getAudioFileExtension("C:\\Docs\\test.m4a")).toBe("m4a");
    expect(getAudioFileExtension("/tmp/noext")).toBeNull();
  });

  it("rejects unsupported extension", () => {
    const result = validateAudioInputSync("C:\\Docs\\playlist.m4u");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("unsupported");
      expect(result.message).toContain("m4u");
      expect(result.message).toContain("wav");
    }
  });

  it("accepts supported extension when file exists", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-audio-val-"));
    const wav = path.join(tmp, "sample.wav");
    fs.writeFileSync(wav, "x");
    const result = validateAudioInputSync(wav);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.extension).toBe("wav");
  });
});

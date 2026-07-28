import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { transcodeToWhisperWav, findFfmpegBinaryInPackDir } from "./transcodeForWhisper.js";

const fixtureDir = path.dirname(fileURLToPath(import.meta.url));

describe("transcodeForWhisper", () => {
  it("finds ffmpeg in nested upstream pack layout", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-ffmpeg-pack-"));
    const nested = path.join(tmp, "ffmpeg-n7.1-latest-win64-gpl-7.1", "bin");
    fs.mkdirSync(nested, { recursive: true });
    const exe = path.join(nested, "ffmpeg.exe");
    fs.writeFileSync(exe, "");
    const prev = process.platform;
    Object.defineProperty(process, "platform", { value: "win32" });
    try {
      expect(findFfmpegBinaryInPackDir(tmp)).toBe(exe);
    } finally {
      Object.defineProperty(process, "platform", { value: prev });
    }
  });

  it("runs ffmpeg and creates output wav", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-transcode-"));
    const scriptPath = path.join(fixtureDir, "fixtures", "fake-ffmpeg.mjs");
    const input = path.join(tmp, "in.mp3");
    fs.writeFileSync(input, "fake audio");
    const outDir = path.join(tmp, "out");
    const wav = await transcodeToWhisperWav(input, outDir, scriptPath);
    expect(wav.endsWith(".wav")).toBe(true);
    expect(fs.existsSync(wav)).toBe(true);
  });
});

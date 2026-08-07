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

  it("passes the loudness filter to ffmpeg", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-transcode-af-"));
    const scriptPath = path.join(fixtureDir, "fixtures", "record-args-ffmpeg.mjs");
    fs.writeFileSync(
      scriptPath,
      `import fs from "node:fs";
const args = process.argv.slice(2);
const output = args[args.length - 1];
fs.writeFileSync(output + ".args.json", JSON.stringify(args));
fs.writeFileSync(output, "pcm");
`,
      "utf8"
    );
    const input = path.join(tmp, "in.mp3");
    fs.writeFileSync(input, "fake audio");

    const wav = await transcodeToWhisperWav(input, path.join(tmp, "out"), scriptPath, {
      normalization: "loudnorm",
    });
    const args: string[] = JSON.parse(fs.readFileSync(`${wav}.args.json`, "utf8"));
    expect(args[args.indexOf("-af") + 1]).toBe("loudnorm=I=-16:TP=-1.5:LRA=11");
    expect(args).toContain("16000");

    fs.rmSync(scriptPath, { force: true });
  });

  it("omits the filter when normalization is off", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-transcode-noaf-"));
    const scriptPath = path.join(fixtureDir, "fixtures", "record-args-off-ffmpeg.mjs");
    fs.writeFileSync(
      scriptPath,
      `import fs from "node:fs";
const args = process.argv.slice(2);
const output = args[args.length - 1];
fs.writeFileSync(output + ".args.json", JSON.stringify(args));
fs.writeFileSync(output, "pcm");
`,
      "utf8"
    );
    const input = path.join(tmp, "in.mp3");
    fs.writeFileSync(input, "fake audio");

    const wav = await transcodeToWhisperWav(input, path.join(tmp, "out"), scriptPath, {
      normalization: "off",
    });
    const args: string[] = JSON.parse(fs.readFileSync(`${wav}.args.json`, "utf8"));
    expect(args).not.toContain("-af");

    fs.rmSync(scriptPath, { force: true });
  });

  it("reuses a cached wav and re-encodes when the source changes", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-transcode-cache-"));
    const scriptPath = path.join(fixtureDir, "fixtures", "fake-ffmpeg.mjs");
    const input = path.join(tmp, "in.mp3");
    const outDir = path.join(tmp, "out");
    fs.writeFileSync(input, "first");

    const first = await transcodeToWhisperWav(input, outDir, scriptPath);
    const firstMtime = fs.statSync(first).mtimeMs;

    const cached = await transcodeToWhisperWav(input, outDir, scriptPath);
    expect(cached).toBe(first);
    expect(fs.statSync(cached).mtimeMs).toBe(firstMtime);

    // Different content and mtime must produce a different cache entry.
    fs.writeFileSync(input, "second content, different length");
    fs.utimesSync(input, new Date(), new Date(Date.now() + 5_000));
    const second = await transcodeToWhisperWav(input, outDir, scriptPath);
    expect(second).not.toBe(first);
  });

  it("changing normalization busts the cache", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-transcode-cache2-"));
    const scriptPath = path.join(fixtureDir, "fixtures", "fake-ffmpeg.mjs");
    const input = path.join(tmp, "in.mp3");
    fs.writeFileSync(input, "audio");
    const outDir = path.join(tmp, "out");

    const loud = await transcodeToWhisperWav(input, outDir, scriptPath, {
      normalization: "loudnorm",
    });
    const off = await transcodeToWhisperWav(input, outDir, scriptPath, {
      normalization: "off",
    });
    expect(loud).not.toBe(off);
  });
});

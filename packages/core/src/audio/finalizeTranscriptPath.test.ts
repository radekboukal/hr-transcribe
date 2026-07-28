import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  finalizeTranscriptBesideSource,
  transcriptPathBesideAudio,
} from "./finalizeTranscriptPath.js";

const tmpDirs: string[] = [];

function mkTmp(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hr-finalize-"));
  tmpDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tmpDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("transcriptPathBesideAudio", () => {
  it("places txt beside source with stem name", () => {
    const dir = mkTmp();
    const audio = path.join(dir, "pohovor.m4a");
    expect(transcriptPathBesideAudio(audio)).toBe(path.join(dir, "pohovor.txt"));
    expect(transcriptPathBesideAudio("D:\\rec\\pohovor.m4a")).toBe(
      path.win32.join("D:\\rec", "pohovor.txt")
    );
  });
});

describe("finalizeTranscriptBesideSource", () => {
  it("writes transcript text beside original when produced in cache", () => {
    const dir = mkTmp();
    const original = path.join(dir, "call.m4a");
    fs.writeFileSync(original, "fake");

    const cacheDir = path.join(dir, "cache");
    fs.mkdirSync(cacheDir);
    const cacheTxt = path.join(cacheDir, "call-abc123.txt");
    fs.writeFileSync(cacheTxt, "Ahoj světe\n");

    const result = finalizeTranscriptBesideSource(original, {
      transcriptPath: cacheTxt,
      transcript: "Ahoj světe",
    });

    const expected = path.join(dir, "call.txt");
    expect(result.transcriptPath).toBe(expected);
    expect(fs.readFileSync(expected, "utf8")).toBe("Ahoj světe\n");
    expect(result.transcript).toBe("Ahoj světe");
  });

  it("overwrites existing final txt", () => {
    const dir = mkTmp();
    const original = path.join(dir, "a.mp3");
    fs.writeFileSync(original, "x");
    const finalPath = path.join(dir, "a.txt");
    fs.writeFileSync(finalPath, "starý\n");

    finalizeTranscriptBesideSource(original, {
      transcript: "nový text",
    });

    expect(fs.readFileSync(finalPath, "utf8")).toBe("nový text\n");
  });

  it("no-op copy when produced path is already final path", () => {
    const dir = mkTmp();
    const original = path.join(dir, "x.wav");
    fs.writeFileSync(original, "wav");
    const finalPath = path.join(dir, "x.txt");
    fs.writeFileSync(finalPath, "obsah\n");

    const result = finalizeTranscriptBesideSource(original, {
      transcriptPath: finalPath,
      transcript: "obsah",
    });

    expect(result.transcriptPath).toBe(finalPath);
    expect(result.transcript).toBe("obsah");
  });
});

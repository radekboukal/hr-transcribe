import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import { fillPrompt } from "./prompts.js";
import { runTranscribeJob, type SttBackendLike } from "./transcribeJob.js";
import path from "node:path";
import { profilesDir, repoRoot } from "./testPaths.js";

describe("prompts", () => {
  it("fillPrompt replaces placeholders", () => {
    const out = fillPrompt("A {{TEMPLATE}} B {{TRANSCRIPT}}", {
      transcript: "hello",
      templateSection: "section",
    });
    expect(out).toBe("A section B hello");
  });
});

describe("runTranscribeJob", () => {
  it("uses tinydiarize model and -tdrz when speaker diarization enabled", async () => {
    let capturedOpts: { modelId: string; extraArgs?: string[]; tinydiarize?: boolean } | null =
      null;
    const backend: SttBackendLike = {
      id: "mock",
      ensureReady: async (opts) => {
        capturedOpts = opts;
      },
      transcribe: async (_audio, opts) => {
        capturedOpts = opts;
        return {
          transcript: "Speaker 1: ahoj",
          language: opts.language,
          profileId: opts.profileId,
        };
      },
    };

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-job-diar-"));
    const audioPath = path.join(tmp, "sample.wav");
    fs.writeFileSync(audioPath, "x");

    await runTranscribeJob({
      audioPath,
      language: "cs",
      speakerDiarizationEnabled: true,
      userDataDir: path.join(tmp, "userdata"),
      profilesDir: profilesDir(),
      promptsDir: path.join(repoRoot(), "prompts"),
      backend,
    });

    expect(capturedOpts?.modelId).toBe("model-small-en-tdrz");
    expect(capturedOpts?.tinydiarize).toBe(true);
    expect(capturedOpts?.extraArgs).toContain("-tdrz");
  });

  it("wires backend and fills prompt", async () => {
    const backend: SttBackendLike = {
      id: "mock",
      ensureReady: async () => {},
      transcribe: async (_audio, opts) => {
        const txt = path.join(tmp, "sample.txt");
        fs.writeFileSync(txt, "Test přepis\n");
        return {
          transcript: "Test přepis",
          transcriptPath: txt,
          language: opts.language,
          profileId: opts.profileId,
        };
      },
    };

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-job-"));
    const audioPath = path.join(tmp, "sample.wav");
    fs.writeFileSync(audioPath, "x");

    const result = await runTranscribeJob({
      audioPath,
      language: "cs",
      userDataDir: path.join(tmp, "userdata"),
      profilesDir: profilesDir(),
      promptsDir: path.join(repoRoot(), "prompts"),
      backend,
      templateSection: "Šablona HR",
    });

    expect(result.transcript).toBe("Test přepis");
    expect(result.promptFilled).toContain("Test přepis");
    expect(result.promptFilled).toContain("Šablona HR");
    expect(fs.readFileSync(path.join(tmp, "sample.txt"), "utf8")).toBe(
      "Šablona HR\n\nTest přepis\n"
    );
  });

  it("finalizes transcript beside anchor when transcoding from cache wav", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-job-anchor-"));
    const original = path.join(tmp, "interview.m4a");
    fs.writeFileSync(original, "fake m4a");
    const cacheWav = path.join(tmp, "cache", "interview-hash.wav");
    fs.mkdirSync(path.dirname(cacheWav), { recursive: true });
    fs.writeFileSync(cacheWav, "wav");
    const cacheTxt = path.join(tmp, "cache", "interview-hash.txt");

    const backend: SttBackendLike = {
      id: "mock",
      ensureReady: async () => {},
      transcribe: async (audioPath, opts) => {
        expect(audioPath).toBe(cacheWav);
        fs.writeFileSync(cacheTxt, "Výsledek přepisu\n");
        return {
          transcript: "Výsledek přepisu",
          transcriptPath: cacheTxt,
          language: opts.language,
          profileId: opts.profileId,
        };
      },
    };

    const result = await runTranscribeJob({
      audioPath: cacheWav,
      transcriptAnchorPath: original,
      language: "cs",
      userDataDir: path.join(tmp, "userdata"),
      profilesDir: profilesDir(),
      promptsDir: path.join(repoRoot(), "prompts"),
      backend,
      templateSection: "Kandidát: Eva",
    });

    const besideOriginal = path.join(tmp, "interview.txt");
    expect(result.transcriptPath).toBe(besideOriginal);
    expect(fs.readFileSync(besideOriginal, "utf8")).toBe(
      "Kandidát: Eva\n\nVýsledek přepisu\n"
    );
  });
});

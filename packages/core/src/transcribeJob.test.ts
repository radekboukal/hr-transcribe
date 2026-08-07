import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import { fillPrompt } from "./prompts.js";
import { runTranscribeJob, type SttBackendLike } from "./transcribeJob.js";
import path from "node:path";
import { profilesDir, repoRoot } from "./testPaths.js";
import { cpuPackIdForOs } from "./profiles/resolvePackId.js";
import type { OsId } from "./types.js";

describe("prompts", () => {
  it("fillPrompt replaces placeholders", () => {
    const out = fillPrompt("A {{TEMPLATE}} B {{TRANSCRIPT}}", {
      transcript: "hello",
      templateSection: "section",
    });
    expect(out).toBe("A section B hello");
  });
});

function hostOs(): OsId {
  return process.platform as OsId;
}

/** Profile whose preferred pack differs from the host CPU pack — otherwise no fallback happens. */
function acceleratedProfileForHost(): string | undefined {
  if (hostOs() === "win32") return "nvidia-8gb-vram";
  if (hostOs() === "darwin") return "apple-silicon-16gb";
  return undefined;
}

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

  it("logs a diagnostic when diarization runs on a non-English recording", async () => {
    const diagnostics: string[] = [];
    const backend: SttBackendLike = {
      id: "mock",
      ensureReady: async () => {},
      transcribe: async (_audio, opts) => ({
        transcript: "Speaker 1: ahoj",
        language: opts.language,
        profileId: opts.profileId,
      }),
    };

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-job-diar-lang-"));
    const audioPath = path.join(tmp, "sample.wav");
    fs.writeFileSync(audioPath, "x");

    const run = (language: "cs" | "en") =>
      runTranscribeJob({
        audioPath,
        language,
        speakerDiarizationEnabled: true,
        userDataDir: path.join(tmp, "userdata"),
        profilesDir: profilesDir(),
        promptsDir: path.join(repoRoot(), "prompts"),
        backend,
        onDiagnostic: (message) => diagnostics.push(message),
      });

    await run("cs");
    expect(diagnostics.some((m) => m.includes("Diarizace na neanglické"))).toBe(true);

    diagnostics.length = 0;
    await run("en");
    expect(diagnostics.some((m) => m.includes("Diarizace na neanglické"))).toBe(false);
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

  it("passes VAD, initial prompt and decode params to the backend", async () => {
    let capturedOpts: Parameters<SttBackendLike["transcribe"]>[1] | null = null;
    const backend: SttBackendLike = {
      id: "mock",
      ensureReady: async () => {},
      transcribe: async (_audio, opts) => {
        capturedOpts = opts;
        return {
          transcript: "Dobrý den, jmenuji se Jana Nováková a pracuji jako vývojářka.",
          language: opts.language,
          profileId: opts.profileId,
        };
      },
    };

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-job-opts-"));
    const audioPath = path.join(tmp, "sample.wav");
    fs.writeFileSync(audioPath, "x");

    await runTranscribeJob({
      audioPath,
      language: "cs",
      whisperVocabulary: "Nováková, uuAiChat",
      decodeMode: "fast",
      userDataDir: path.join(tmp, "userdata"),
      profilesDir: profilesDir(),
      promptsDir: path.join(repoRoot(), "prompts"),
      backend,
    });

    expect(capturedOpts!.vad?.modelId).toBe("model-vad-silero-v5");
    expect(capturedOpts!.initialPrompt).toContain("Nováková, uuAiChat");
    expect(capturedOpts!.decode).toEqual({ temperature: 0, beamSize: 3, bestOf: 1 });
  });

  it("omits VAD when disabled in settings", async () => {
    let capturedOpts: Parameters<SttBackendLike["transcribe"]>[1] | null = null;
    const backend: SttBackendLike = {
      id: "mock",
      ensureReady: async () => {},
      transcribe: async (_audio, opts) => {
        capturedOpts = opts;
        return { transcript: "ahoj", language: opts.language, profileId: opts.profileId };
      },
    };

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-job-novad-"));
    const audioPath = path.join(tmp, "sample.wav");
    fs.writeFileSync(audioPath, "x");

    await runTranscribeJob({
      audioPath,
      language: "cs",
      vadEnabled: false,
      userDataDir: path.join(tmp, "userdata"),
      profilesDir: profilesDir(),
      promptsDir: path.join(repoRoot(), "prompts"),
      backend,
    });

    expect(capturedOpts!.vad).toBeNull();
  });

  it("retries with escalated decode params when the transcript looks broken", async () => {
    const seen: Array<{ temperature: number; beamSize: number }> = [];
    const backend: SttBackendLike = {
      id: "mock",
      ensureReady: async () => {},
      transcribe: async (_audio, opts) => {
        seen.push({
          temperature: opts.decode!.temperature,
          beamSize: opts.decode!.beamSize,
        });
        const looping = seen.length === 1;
        return {
          transcript: looping
            ? Array.from({ length: 200 }, () => "Titulky vytvořil někdo jiný.").join("\n")
            : "Dobrý den, povězte mi něco o své poslední pozici a o tom, co vás motivuje.",
          language: opts.language,
          profileId: opts.profileId,
        };
      },
    };

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-job-retry-"));
    const audioPath = path.join(tmp, "sample.wav");
    fs.writeFileSync(audioPath, "x");

    const result = await runTranscribeJob({
      audioPath,
      language: "cs",
      decodeMode: "balanced",
      userDataDir: path.join(tmp, "userdata"),
      profilesDir: profilesDir(),
      promptsDir: path.join(repoRoot(), "prompts"),
      backend,
    });

    expect(seen).toHaveLength(2);
    expect(seen[1]!.temperature).toBeGreaterThan(seen[0]!.temperature);
    expect(result.attempts).toBe(2);
    expect(result.transcript).toContain("motivuje");
  });

  it("does not retry when retryOnWeakTranscript is off", async () => {
    let calls = 0;
    const backend: SttBackendLike = {
      id: "mock",
      ensureReady: async () => {},
      transcribe: async (_audio, opts) => {
        calls += 1;
        return {
          transcript: Array.from({ length: 200 }, () => "Pořád to samé.").join("\n"),
          language: opts.language,
          profileId: opts.profileId,
        };
      },
    };

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-job-noretry-"));
    const audioPath = path.join(tmp, "sample.wav");
    fs.writeFileSync(audioPath, "x");

    const result = await runTranscribeJob({
      audioPath,
      language: "cs",
      retryOnWeakTranscript: false,
      userDataDir: path.join(tmp, "userdata"),
      profilesDir: profilesDir(),
      promptsDir: path.join(repoRoot(), "prompts"),
      backend,
    });

    expect(calls).toBe(1);
    expect(result.attempts).toBe(1);
  });

  it("falls back to the original audio when ffmpeg is unavailable", async () => {
    let receivedPath = "";
    const backend: SttBackendLike = {
      id: "mock",
      ensureReady: async () => {},
      transcribe: async (audio, opts) => {
        receivedPath = audio;
        return { transcript: "ahoj", language: opts.language, profileId: opts.profileId };
      },
    };

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-job-noffmpeg-"));
    const audioPath = path.join(tmp, "sample.wav");
    fs.writeFileSync(audioPath, "x");

    const result = await runTranscribeJob({
      audioPath,
      language: "cs",
      audioPreparation: {
        ffmpegPath: null,
        cacheDir: path.join(tmp, "cache"),
        normalization: "loudnorm",
      },
      userDataDir: path.join(tmp, "userdata"),
      profilesDir: profilesDir(),
      promptsDir: path.join(repoRoot(), "prompts"),
      backend,
    });

    expect(receivedPath).toBe(audioPath);
    expect(result.audioPrepared).toBe(false);
  });

  it.skipIf(!acceleratedProfileForHost())(
    "reports a runtime pack fallback when the preferred pack is not installed",
    async () => {
      let capturedPackId = "";
      const backend: SttBackendLike = {
        id: "mock",
        ensureReady: async () => {},
        transcribe: async (_audio, opts) => {
          capturedPackId = opts.packId;
          return { transcript: "ahoj", language: opts.language, profileId: opts.profileId };
        },
      };

      const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-job-packfb-"));
      const audioPath = path.join(tmp, "sample.wav");
      fs.writeFileSync(audioPath, "x");
      const cpuPackId = cpuPackIdForOs(hostOs());

      const result = await runTranscribeJob({
        audioPath,
        language: "cs",
        profileOverrideId: acceleratedProfileForHost()!,
        isPackInstalled: (packId) => packId === cpuPackId,
        userDataDir: path.join(tmp, "userdata"),
        profilesDir: profilesDir(),
        promptsDir: path.join(repoRoot(), "prompts"),
        backend,
      });

      expect(capturedPackId).toBe(cpuPackId);
      expect(result.packFallbackUsed).toBe(true);
    }
  );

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

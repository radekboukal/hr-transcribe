import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { WhisperCppBackend } from "./WhisperCppBackend.js";

const fakeWhisper = `import fs from "node:fs";
const args = process.argv.slice(2);
let audio = "";
for (let i = 0; i < args.length; i++) {
  if (args[i] === "-f" && args[i + 1]) audio = args[i + 1];
}
if (audio) {
  const txt = audio.replace(/\\.[^.]+$/, "") + ".txt";
  fs.writeFileSync(txt, "fake transcript line\\n");
}
`;

describe("WhisperCppBackend", () => {
  it("transcribe returns text from fake CLI", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-stt-"));
    const scriptPath = path.join(tmp, "fake-whisper.mjs");
    fs.writeFileSync(scriptPath, fakeWhisper, "utf8");

    const userData = path.join(tmp, "userdata");
    const packsRoot = path.join(userData, "runtime-packs", "whisper-darwin-arm64-cpu");
    fs.mkdirSync(packsRoot, { recursive: true });
    fs.copyFileSync(scriptPath, path.join(packsRoot, "main"));
    fs.writeFileSync(path.join(packsRoot, ".installed"), "");

    const modelsRoot = path.join(userData, "models", "model-small");
    fs.mkdirSync(modelsRoot, { recursive: true });
    fs.writeFileSync(path.join(modelsRoot, "ggml-small.bin"), "x");
    fs.writeFileSync(path.join(modelsRoot, ".installed"), "");

    const audioPath = path.join(tmp, "audio.wav");
    fs.writeFileSync(audioPath, "wav");

    const registry = {
      baseUrl: "https://example.invalid",
      source: "internal-github-releases",
      publicFallbackEnabled: false,
      packs: {
        "whisper-darwin-arm64-cpu": {
          releaseTag: "t",
          asset: "x.zip",
          sha256: "REPLACE_AFTER_BUILD",
        },
      },
      models: {
        "model-small": {
          releaseTag: "t",
          asset: "ggml-small.bin",
          sha256: "REPLACE_AFTER_BUILD",
        },
      },
    };

    const backend = new WhisperCppBackend({
      registry,
      binaryPath: scriptPath,
    });

    const opts = {
      language: "cs" as const,
      packId: "whisper-darwin-arm64-cpu",
      modelId: "model-small",
      profileId: "test",
      userDataDir: userData,
    };

    await backend.ensureReady(opts);
    const result = await backend.transcribe(audioPath, opts);
    expect(result.transcript).toBe("fake transcript line");
  });

  it("formats tinydiarize SPEAKER_TURN into Speaker N labels", async () => {
    const fakeWhisperTdrz = `import fs from "node:fs";
const args = process.argv.slice(2);
let audio = "";
let of = "";
for (let i = 0; i < args.length; i++) {
  if (args[i] === "-f" && args[i + 1]) audio = args[i + 1];
  if (args[i] === "-of" && args[i + 1]) of = args[i + 1];
}
if (!args.includes("-tdrz")) process.exit(2);
const base = of || audio.replace(/\\.[^.]+$/, "");
fs.writeFileSync(base + ".txt", "[00:00:00.000 --> 00:00:01.000] Hello. [SPEAKER_TURN]\\n[00:00:01.000 --> 00:00:02.000] Hi.\\n");
fs.writeFileSync(base + ".json", JSON.stringify({
  transcription: [
    { text: " Hello.", speaker_turn_next: true },
    { text: " Hi.", speaker_turn_next: false }
  ]
}));
`;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-stt-tdrz-"));
    const scriptPath = path.join(tmp, "fake-whisper-tdrz.mjs");
    fs.writeFileSync(scriptPath, fakeWhisperTdrz, "utf8");

    const userData = path.join(tmp, "userdata");
    const packsRoot = path.join(userData, "runtime-packs", "whisper-darwin-arm64-cpu");
    fs.mkdirSync(packsRoot, { recursive: true });
    fs.writeFileSync(path.join(packsRoot, ".installed"), "");

    const modelsRoot = path.join(userData, "models", "model-small-en-tdrz");
    fs.mkdirSync(modelsRoot, { recursive: true });
    fs.writeFileSync(path.join(modelsRoot, "ggml-small.en-tdrz.bin"), "x");
    fs.writeFileSync(path.join(modelsRoot, ".installed"), "");

    const audioPath = path.join(tmp, "audio.wav");
    fs.writeFileSync(audioPath, "wav");

    const registry = {
      baseUrl: "https://example.invalid",
      source: "internal-github-releases",
      publicFallbackEnabled: false,
      packs: {
        "whisper-darwin-arm64-cpu": {
          releaseTag: "t",
          asset: "x.zip",
          sha256: "REPLACE_AFTER_BUILD",
        },
      },
      models: {
        "model-small-en-tdrz": {
          releaseTag: "t",
          asset: "ggml-small.en-tdrz.bin",
          sha256: "REPLACE_AFTER_BUILD",
        },
      },
    };

    const backend = new WhisperCppBackend({
      registry,
      binaryPath: scriptPath,
    });

    const opts = {
      language: "en" as const,
      packId: "whisper-darwin-arm64-cpu",
      modelId: "model-small-en-tdrz",
      profileId: "test",
      userDataDir: userData,
      tinydiarize: true,
      extraArgs: ["-tdrz"],
    };

    await backend.ensureReady(opts);
    const result = await backend.transcribe(audioPath, opts);
    expect(result.transcript).toBe("Speaker 1: Hello.\n\nSpeaker 2: Hi.");
  });

  it("throws when whisper produces no transcript file", async () => {
    const fakeWhisperSilent = `process.exit(0);`;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-stt-empty-"));
    const scriptPath = path.join(tmp, "fake-whisper-silent.mjs");
    fs.writeFileSync(scriptPath, fakeWhisperSilent, "utf8");

    const userData = path.join(tmp, "userdata");
    const packsRoot = path.join(userData, "runtime-packs", "whisper-darwin-arm64-cpu");
    fs.mkdirSync(packsRoot, { recursive: true });
    fs.writeFileSync(path.join(packsRoot, ".installed"), "");

    const modelsRoot = path.join(userData, "models", "model-small");
    fs.mkdirSync(modelsRoot, { recursive: true });
    fs.writeFileSync(path.join(modelsRoot, "ggml-small.bin"), "x");
    fs.writeFileSync(path.join(modelsRoot, ".installed"), "");

    const audioPath = path.join(tmp, "audio.wav");
    fs.writeFileSync(audioPath, "wav");

    const registry = {
      baseUrl: "https://example.invalid",
      source: "internal-github-releases",
      publicFallbackEnabled: false,
      packs: {
        "whisper-darwin-arm64-cpu": {
          releaseTag: "t",
          asset: "x.zip",
          sha256: "REPLACE_AFTER_BUILD",
        },
      },
      models: {
        "model-small": {
          releaseTag: "t",
          asset: "ggml-small.bin",
          sha256: "REPLACE_AFTER_BUILD",
        },
      },
    };

    const backend = new WhisperCppBackend({
      registry,
      binaryPath: scriptPath,
    });

    const opts = {
      language: "cs" as const,
      packId: "whisper-darwin-arm64-cpu",
      modelId: "model-small",
      profileId: "test",
      userDataDir: userData,
      audioDurationSec: 30,
    };

    await backend.ensureReady(opts);
    await expect(backend.transcribe(audioPath, opts)).rejects.toThrow(/TRANSCRIPTION_EMPTY/);
  });
});

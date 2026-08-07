import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import type { TranscribeProgress } from "@hr-transcribe/core";
import { TranscriptionEmptyError } from "@hr-transcribe/core";
import { TranscribeCancelledError } from "@hr-transcribe/core";
import {
  whisperDecodeArgs,
  whisperInitialPromptArgs,
  whisperVadArgs,
} from "@hr-transcribe/core";
import { ensureArtifact, getArtifactEntry, type Registry } from "@hr-transcribe/artifacts";
import type { TranscribeOptions, TranscribeResult } from "./SttBackend.js";
import type { SttBackend } from "./SttBackend.js";
import {
  formatTinyDiarizeTranscript,
  parseWhisperJsonSegments,
} from "./formatTinyDiarizeTranscript.js";
import {
  parsePercentFromLine,
  parseSegmentEndSeconds,
  percentFromProcessedAudio,
} from "./whisperProgressParse.js";

function loadTinyDiarizeJsonSegments(jsonPath: string) {
  if (!fs.existsSync(jsonPath)) return undefined;
  try {
    const parsed = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as unknown;
    return parseWhisperJsonSegments(parsed);
  } catch {
    return undefined;
  }
}

export interface WhisperCppBackendOptions {
  registry: Registry;
  registryPath?: string;
  /** Override whisper.cpp binary (for tests). */
  binaryPath?: string;
  fetchImpl?: typeof fetch;
}

function findBinary(packDir: string): string {
  const candidates =
    process.platform === "win32"
      ? ["whisper-cli.exe", "main.exe", "whisper.exe"]
      : ["whisper-cli", "main", "whisper"];
  for (const name of candidates) {
    const p = path.join(packDir, name);
    if (fs.existsSync(p)) return p;
    const inBin = path.join(packDir, "bin", name);
    if (fs.existsSync(inBin)) return inBin;
    const inRelease = path.join(packDir, "Release", name);
    if (fs.existsSync(inRelease)) return inRelease;
  }
  throw new Error(`whisper.cpp binary not found in ${packDir}`);
}

function findModelFile(modelDir: string, assetName: string): string {
  const direct = path.join(modelDir, assetName);
  if (fs.existsSync(direct)) return direct;
  const entries = fs.readdirSync(modelDir, { withFileTypes: true });
  for (const e of entries) {
    if (e.isFile() && e.name.endsWith(".bin")) {
      return path.join(modelDir, e.name);
    }
  }
  throw new Error(`Model file not found in ${modelDir}`);
}

function hasOutputFileArg(extraArgs: string[] | undefined): boolean {
  return extraArgs?.some((a) => a === "-of" || a === "--output-file") ?? false;
}

function resolveTranscriptTxtPath(audioPath: string): string {
  const outBase = audioPath.replace(/\.[^.]+$/, "");
  const primary = `${outBase}.txt`;
  if (fs.existsSync(primary)) return primary;
  const alongside = `${audioPath}.txt`;
  if (fs.existsSync(alongside)) return alongside;
  return primary;
}

function hasPrintProgressArg(extraArgs: string[] | undefined): boolean {
  if (!extraArgs?.length) return false;
  return extraArgs.some(
    (a) => a === "-pp" || a === "--print-progress" || a === "--print_progress"
  );
}

function emitProgress(
  opts: TranscribeOptions,
  startedAt: number,
  partial: Omit<TranscribeProgress, "elapsedMs">
): void {
  const elapsedMs = Date.now() - startedAt;
  let etaMs: number | null = partial.etaMs ?? null;
  if (
    etaMs == null &&
    partial.percent != null &&
    partial.percent > 0 &&
    partial.percent < 100
  ) {
    etaMs = Math.round((elapsedMs * (100 - partial.percent)) / partial.percent);
  }
  opts.onProgress?.({
    ...partial,
    elapsedMs,
    etaMs,
  });
}

function handleStderrLine(
  line: string,
  opts: TranscribeOptions,
  startedAt: number,
  state: { lastPercent: number | null; lastEmitAt: number }
): void {
  let percent = parsePercentFromLine(line);
  if (percent == null && opts.audioDurationSec) {
    const endSec = parseSegmentEndSeconds(line);
    if (endSec != null) {
      percent = percentFromProcessedAudio(endSec, opts.audioDurationSec);
    }
  }
  if (percent == null) return;
  if (state.lastPercent != null && percent < state.lastPercent) return;
  state.lastPercent = percent;
  const now = Date.now();
  if (now - state.lastEmitAt < 1000 && percent < 100) return;
  state.lastEmitAt = now;
  emitProgress(opts, startedAt, {
    phase: "transcribing",
    percent,
    etaMs: null,
    message: `Přepis… ${percent} %`,
  });
}

export class WhisperCppBackend implements SttBackend {
  readonly id = "whisper-cpp";
  private packDir: string | null = null;
  private modelPath: string | null = null;
  private vadModelPath: string | null = null;
  private vadModelId: string | null = null;

  constructor(private readonly options: WhisperCppBackendOptions) {}

  async ensureReady(opts: TranscribeOptions): Promise<void> {
    const pack = await ensureArtifact({
      id: opts.packId,
      kind: "pack",
      registry: this.options.registry,
      userDataDir: opts.userDataDir,
      fetchImpl: this.options.fetchImpl,
    });
    const model = await ensureArtifact({
      id: opts.modelId,
      kind: "model",
      registry: this.options.registry,
      userDataDir: opts.userDataDir,
      fetchImpl: this.options.fetchImpl,
    });
    const modelEntry = getArtifactEntry(this.options.registry, opts.modelId, "model");
    this.packDir = pack.localPath;
    this.modelPath = findModelFile(model.localPath, modelEntry.asset);

    await this.ensureVadModel(opts);
  }

  /** VAD is optional: a failed download degrades to transcription without VAD. */
  private async ensureVadModel(opts: TranscribeOptions): Promise<void> {
    const vad = opts.vad;
    if (!vad) {
      this.vadModelPath = null;
      this.vadModelId = null;
      return;
    }
    if (this.vadModelPath && this.vadModelId === vad.modelId) return;

    try {
      const artifact = await ensureArtifact({
        id: vad.modelId,
        kind: "model",
        registry: this.options.registry,
        userDataDir: opts.userDataDir,
        fetchImpl: this.options.fetchImpl,
      });
      const entry = getArtifactEntry(this.options.registry, vad.modelId, "model");
      this.vadModelPath = findModelFile(artifact.localPath, entry.asset);
      this.vadModelId = vad.modelId;
    } catch {
      this.vadModelPath = null;
      this.vadModelId = null;
    }
  }

  async transcribe(audioPath: string, opts: TranscribeOptions): Promise<TranscribeResult> {
    if (!this.packDir || !this.modelPath) {
      await this.ensureReady(opts);
    }
    const binary = this.options.binaryPath ?? findBinary(this.packDir!);
    const outBase = audioPath.replace(/\.[^.]+$/, "");

    const args = [
      "-m",
      this.modelPath!,
      "-f",
      audioPath,
      "-l",
      opts.language,
      "-otxt",
    ];
    if (!hasOutputFileArg(opts.extraArgs)) {
      args.push("-of", outBase);
    }
    if (opts.threads != null && opts.threads > 0) {
      args.push("-t", String(opts.threads));
    }
    if (!hasPrintProgressArg(opts.extraArgs)) {
      args.push("-pp");
    }
    if (opts.tinydiarize) {
      args.push("-oj");
    }
    if (opts.decode) {
      args.push(...whisperDecodeArgs(opts.decode));
    }
    if (opts.initialPrompt) {
      args.push(...whisperInitialPromptArgs(opts.initialPrompt));
    }
    if (opts.vad && this.vadModelPath) {
      args.push(...whisperVadArgs(this.vadModelPath, opts.vad.settings));
    }
    // User/profile overrides come last so an explicit flag wins over the defaults above.
    if (opts.extraArgs?.length) args.push(...opts.extraArgs);

    const startedAt = Date.now();
    emitProgress(opts, startedAt, {
      phase: "starting",
      percent: null,
      etaMs: null,
      message: "Spouštím přepis…",
    });

    const stderrTail: string[] = [];
    const MAX_STDERR_TAIL = 20;

    await new Promise<void>((resolve, reject) => {
      if (opts.signal?.aborted) {
        reject(new TranscribeCancelledError());
        return;
      }

      const isNodeScript =
        binary.endsWith(".mjs") || binary.endsWith(".js") || binary.endsWith(".cjs");
      const cmd = isNodeScript ? process.execPath : binary;
      const spawnArgs = isNodeScript ? [binary, ...args] : args;
      const child = spawn(cmd, spawnArgs, {
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });

      let aborted = false;
      const onAbort = () => {
        aborted = true;
        child.kill();
      };
      opts.signal?.addEventListener("abort", onAbort, { once: true });

      const progressState = { lastPercent: null as number | null, lastEmitAt: 0 };

      const onData = (chunk: Buffer) => {
        const text = chunk.toString("utf8");
        for (const line of text.split(/\r?\n/)) {
          if (!line.trim()) continue;
          stderrTail.push(line);
          if (stderrTail.length > MAX_STDERR_TAIL) stderrTail.shift();
          handleStderrLine(line, opts, startedAt, progressState);
        }
      };

      child.stderr?.on("data", onData);
      child.stdout?.on("data", onData);

      child.on("error", (err) => {
        opts.signal?.removeEventListener("abort", onAbort);
        reject(err);
      });
      child.on("close", (code) => {
        opts.signal?.removeEventListener("abort", onAbort);
        if (aborted) {
          reject(new TranscribeCancelledError());
          return;
        }
        if (code === 0) resolve();
        else {
          const tail = stderrTail.slice(-8).join("\n");
          reject(
            new Error(
              `whisper.cpp exited with code ${code}${tail ? `:\n${tail}` : ""}`
            )
          );
        }
      });
    });

    emitProgress(opts, startedAt, {
      phase: "done",
      percent: 100,
      etaMs: 0,
      message: "Přepis dokončen",
    });

    const txtPath = resolveTranscriptTxtPath(audioPath);
    let transcript = fs.existsSync(txtPath)
      ? fs.readFileSync(txtPath, "utf8").trim()
      : "";

    if (opts.tinydiarize && transcript.length > 0) {
      const jsonPath = `${outBase}.json`;
      const jsonSegments = loadTinyDiarizeJsonSegments(jsonPath);
      transcript = formatTinyDiarizeTranscript({
        rawText: transcript,
        jsonSegments,
      }).trim();
      fs.writeFileSync(txtPath, `${transcript}\n`, "utf8");
    }

    const durationSec = opts.audioDurationSec;
    const missingOutput = !fs.existsSync(txtPath);
    const emptyText = transcript.length === 0;
    const likelyFailed =
      missingOutput ||
      (emptyText && (durationSec == null || durationSec > 1));

    if (likelyFailed) {
      throw new TranscriptionEmptyError(
        "TRANSCRIPTION_EMPTY: Přepis se nevytvořil — audio se nepodařilo zpracovat (špatný formát nebo přípona). Zkuste převod na WAV."
      );
    }

    return {
      transcript,
      transcriptPath: txtPath,
      language: opts.language,
      profileId: opts.profileId,
    };
  }
}

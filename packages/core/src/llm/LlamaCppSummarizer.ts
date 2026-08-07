import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { TranscribeCancelledError } from "../errors.js";
import type { LanguageCode } from "../types.js";
import {
  buildLocalSummaryPrompt,
  type LocalSummaryPrompt,
} from "./localSummaryPrompt.js";

/**
 * Fully local summarization through the `llama-cli` binary from a runtime pack.
 *
 * A subprocess rather than a native binding (`node-llama-cpp`) keeps the same
 * properties as the whisper backend: no compiler on the user's machine, a crash cannot
 * take down Electron, and swapping CPU for a CUDA pack needs no rebuild.
 */

export interface LocalSummaryProgress {
  phase: "loading" | "generating" | "done";
  message: string;
  elapsedMs: number;
}

export interface LlamaCppSummarizerOptions {
  binaryPath: string;
  modelPath: string;
  /** Context window; must fit prompt plus generated tokens. */
  contextSize?: number;
  maxTokens?: number;
  threads?: number | null;
  /** Layers offloaded to GPU; 0 forces CPU. */
  gpuLayers?: number;
  temperature?: number;
  tempDir?: string;
}

export interface SummarizeInput {
  transcript: string;
  language: LanguageCode;
  templateSection?: string;
  onProgress?: (progress: LocalSummaryProgress) => void;
  signal?: AbortSignal;
}

export interface SummarizeResult {
  summary: string;
  truncated: boolean;
  elapsedMs: number;
}

const DEFAULT_CONTEXT_SIZE = 16_384;
const DEFAULT_MAX_TOKENS = 1_200;
const DEFAULT_TEMPERATURE = 0.2;

function findBinary(packDir: string, names: string[], maxDepth = 3): string | null {
  const walk = (dir: string, depth: number): string | null => {
    for (const name of names) {
      const direct = path.join(dir, name);
      if (fs.existsSync(direct)) return direct;
      const inBin = path.join(dir, "bin", name);
      if (fs.existsSync(inBin)) return inBin;
    }
    if (depth >= maxDepth) return null;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return null;
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const nested = walk(path.join(dir, entry.name), depth + 1);
      if (nested) return nested;
    }
    return null;
  };
  return walk(packDir, 0);
}

export function findLlamaBinaryInPackDir(
  packDir: string,
  names: string[]
): string | null {
  return findBinary(packDir, names);
}

/** llama-cli prints load and timing diagnostics on stderr; only stdout is the answer. */
function cleanGeneratedText(raw: string): string {
  return raw
    .replace(/\[end of text\]\s*$/i, "")
    .replace(/<\|[^|]*\|>/g, "")
    .trim();
}

export class LlamaCppSummarizer {
  constructor(private readonly options: LlamaCppSummarizerOptions) {}

  async summarize(input: SummarizeInput): Promise<SummarizeResult> {
    if (!fs.existsSync(this.options.binaryPath)) {
      throw new Error(
        "LLM_BINARY_MISSING: Chybí lokální jazykový model (llama.cpp). Stáhněte ho v nastavení lokálního shrnutí."
      );
    }
    if (!fs.existsSync(this.options.modelPath)) {
      throw new Error(
        "LLM_MODEL_MISSING: Chybí soubor modelu pro lokální shrnutí. Stáhněte ho v nastavení."
      );
    }

    const prompt = buildLocalSummaryPrompt({
      transcript: input.transcript,
      language: input.language,
      templateSection: input.templateSection,
    });

    const promptFile = this.writePromptFile(prompt);
    const startedAt = Date.now();

    input.onProgress?.({
      phase: "loading",
      message: "Načítám lokální model…",
      elapsedMs: 0,
    });

    try {
      const stdout = await this.runLlamaCli(promptFile, input, startedAt);
      const summary = cleanGeneratedText(stdout);
      if (!summary) {
        throw new Error(
          "LLM_EMPTY: Lokální model nevrátil žádný text. Zkuste kratší přepis nebo menší model."
        );
      }
      input.onProgress?.({
        phase: "done",
        message: "Shrnutí hotové.",
        elapsedMs: Date.now() - startedAt,
      });
      return {
        summary,
        truncated: prompt.truncated,
        elapsedMs: Date.now() - startedAt,
      };
    } finally {
      try {
        fs.rmSync(promptFile, { force: true });
      } catch {
        /* best effort */
      }
    }
  }

  private writePromptFile(prompt: LocalSummaryPrompt): string {
    const dir = this.options.tempDir ?? os.tmpdir();
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `hr-summary-${randomBytes(8).toString("hex")}.txt`);
    fs.writeFileSync(file, prompt.text, "utf8");
    return file;
  }

  private buildArgs(promptFile: string): string[] {
    const o = this.options;
    const args = [
      "-m",
      o.modelPath,
      "-f",
      promptFile,
      "-n",
      String(o.maxTokens ?? DEFAULT_MAX_TOKENS),
      "-c",
      String(o.contextSize ?? DEFAULT_CONTEXT_SIZE),
      "--temp",
      String(o.temperature ?? DEFAULT_TEMPERATURE),
      // Single-shot completion: no interactive turn handling, no prompt echoed to stdout.
      "-no-cnv",
      "--no-display-prompt",
      "--jinja",
    ];
    if (o.threads != null && o.threads > 0) {
      args.push("-t", String(o.threads));
    }
    if (o.gpuLayers != null) {
      args.push("-ngl", String(o.gpuLayers));
    }
    return args;
  }

  private runLlamaCli(
    promptFile: string,
    input: SummarizeInput,
    startedAt: number
  ): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      if (input.signal?.aborted) {
        reject(new TranscribeCancelledError());
        return;
      }

      const child = spawn(this.options.binaryPath, this.buildArgs(promptFile), {
        stdio: ["ignore", "pipe", "pipe"],
        windowsHide: true,
      });

      let aborted = false;
      const onAbort = () => {
        aborted = true;
        child.kill();
      };
      input.signal?.addEventListener("abort", onAbort, { once: true });

      let stdout = "";
      let stderrTail: string[] = [];
      let sawFirstToken = false;

      child.stdout?.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
        if (!sawFirstToken && stdout.trim().length > 0) {
          sawFirstToken = true;
          input.onProgress?.({
            phase: "generating",
            message: "Generuji shrnutí…",
            elapsedMs: Date.now() - startedAt,
          });
        }
      });

      child.stderr?.on("data", (chunk: Buffer) => {
        for (const line of chunk.toString("utf8").split(/\r?\n/)) {
          if (!line.trim()) continue;
          stderrTail.push(line);
          if (stderrTail.length > 20) stderrTail = stderrTail.slice(-20);
        }
      });

      child.on("error", (err) => {
        input.signal?.removeEventListener("abort", onAbort);
        reject(err);
      });

      child.on("close", (code) => {
        input.signal?.removeEventListener("abort", onAbort);
        if (aborted) {
          reject(new TranscribeCancelledError());
          return;
        }
        if (code === 0) {
          resolve(stdout);
          return;
        }
        const tail = stderrTail.slice(-8).join("\n");
        reject(
          new Error(`llama-cli skončil s kódem ${code}${tail ? `:\n${tail}` : ""}`)
        );
      });
    });
  }
}

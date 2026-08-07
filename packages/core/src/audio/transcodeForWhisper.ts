import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { TranscribeCancelledError } from "../errors.js";
import {
  audioNormalizationFilter,
  DEFAULT_AUDIO_NORMALIZATION,
  type AudioNormalization,
} from "./audioNormalization.js";

function findFfmpegBinaryInDir(dir: string, names: string[]): string | null {
  for (const name of names) {
    const direct = path.join(dir, name);
    if (fs.existsSync(direct)) return direct;
    const inBin = path.join(dir, "bin", name);
    if (fs.existsSync(inBin)) return inBin;
  }
  return null;
}

/** Locate ffmpeg CLI in a runtime pack (flat layout or upstream archives e.g. BtbN). */
export function findFfmpegBinaryInPackDir(packDir: string, maxDepth = 4): string | null {
  const names =
    process.platform === "win32" ? ["ffmpeg.exe"] : ["ffmpeg"];

  function walk(dir: string, depth: number): string | null {
    const hit = findFfmpegBinaryInDir(dir, names);
    if (hit) return hit;
    if (depth >= maxDepth) return null;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return null;
    }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const nested = walk(path.join(dir, e.name), depth + 1);
      if (nested) return nested;
    }
    return null;
  }

  return walk(packDir, 0);
}

export function resolveFfmpegBinaryPath(userDataDir: string, ffmpegPackId: string): string | null {
  const packDir = path.join(userDataDir, "runtime-packs", ffmpegPackId);
  const marker = path.join(packDir, ".installed");
  if (!fs.existsSync(marker)) return null;
  return findFfmpegBinaryInPackDir(packDir);
}

/**
 * Cache key covers the source identity (path, size, mtime) and the conversion settings,
 * so editing or replacing a recording — or changing normalization — never reuses a
 * stale WAV.
 */
function transcodeOutputPath(
  outputDir: string,
  inputPath: string,
  normalization: AudioNormalization
): string {
  let fingerprint = `${inputPath}|${normalization}`;
  try {
    const stat = fs.statSync(inputPath);
    fingerprint += `|${stat.size}|${Math.round(stat.mtimeMs)}`;
  } catch {
    /* missing file is reported by the caller */
  }
  const hash = createHash("sha256").update(fingerprint).digest("hex").slice(0, 16);
  const base = path.basename(inputPath, path.extname(inputPath));
  return path.join(outputDir, `${base}-${hash}.wav`);
}

export interface TranscodeToWhisperWavOptions {
  normalization?: AudioNormalization;
  /** Reuse a previously produced WAV with the same fingerprint (default true). */
  useCache?: boolean;
  signal?: AbortSignal;
}

export async function transcodeToWhisperWav(
  inputPath: string,
  outputDir: string,
  ffmpegPath: string,
  options: TranscodeToWhisperWavOptions = {}
): Promise<string> {
  if (!fs.existsSync(inputPath)) {
    throw new Error("Soubor pro převod neexistuje.");
  }
  if (!fs.existsSync(ffmpegPath)) {
    throw new Error(
      "FFMPEG_MISSING: Převod vyžaduje stažený ffmpeg — dokončete přípravu v kroku 1 (Stáhnout potřebné soubory)."
    );
  }

  const normalization = options.normalization ?? DEFAULT_AUDIO_NORMALIZATION;
  fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = transcodeOutputPath(outputDir, inputPath, normalization);

  if (options.useCache !== false && fs.existsSync(outputPath)) {
    try {
      if (fs.statSync(outputPath).size > 0) return outputPath;
    } catch {
      /* fall through and re-encode */
    }
  }

  const filter = audioNormalizationFilter(normalization);
  const args = ["-y", "-i", inputPath];
  if (filter) args.push("-af", filter);
  args.push("-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", outputPath);

  await new Promise<void>((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new TranscribeCancelledError());
      return;
    }

    const isNodeScript =
      ffmpegPath.endsWith(".mjs") || ffmpegPath.endsWith(".js") || ffmpegPath.endsWith(".cjs");
    const cmd = isNodeScript ? process.execPath : ffmpegPath;
    const spawnArgs = isNodeScript ? [ffmpegPath, ...args] : args;
    const child = spawn(cmd, spawnArgs, {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    let aborted = false;
    const onAbort = () => {
      aborted = true;
      child.kill();
    };
    options.signal?.addEventListener("abort", onAbort, { once: true });

    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => {
      options.signal?.removeEventListener("abort", onAbort);
      reject(err);
    });
    child.on("close", (code) => {
      options.signal?.removeEventListener("abort", onAbort);
      if (aborted) {
        try {
          fs.rmSync(outputPath, { force: true });
        } catch {
          /* best effort */
        }
        reject(new TranscribeCancelledError());
        return;
      }
      if (code === 0 && fs.existsSync(outputPath)) resolve();
      else {
        const tail = stderr.split(/\r?\n/).slice(-6).join("\n");
        reject(
          new Error(
            `Převod na WAV selhal (ffmpeg exit ${code})${tail ? `:\n${tail}` : ""}`
          )
        );
      }
    });
  });

  return outputPath;
}

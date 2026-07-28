import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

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

function transcodeOutputPath(outputDir: string, inputPath: string): string {
  const hash = createHash("sha256").update(inputPath).digest("hex").slice(0, 16);
  const base = path.basename(inputPath, path.extname(inputPath));
  return path.join(outputDir, `${base}-${hash}.wav`);
}

export async function transcodeToWhisperWav(
  inputPath: string,
  outputDir: string,
  ffmpegPath: string
): Promise<string> {
  if (!fs.existsSync(inputPath)) {
    throw new Error("Soubor pro převod neexistuje.");
  }
  if (!fs.existsSync(ffmpegPath)) {
    throw new Error(
      "FFMPEG_MISSING: Převod vyžaduje stažený ffmpeg — dokončete přípravu v kroku 1 (Stáhnout potřebné soubory)."
    );
  }

  fs.mkdirSync(outputDir, { recursive: true });
  const outputPath = transcodeOutputPath(outputDir, inputPath);

  const args = [
    "-y",
    "-i",
    inputPath,
    "-ar",
    "16000",
    "-ac",
    "1",
    "-c:a",
    "pcm_s16le",
    outputPath,
  ];

  await new Promise<void>((resolve, reject) => {
    const isNodeScript =
      ffmpegPath.endsWith(".mjs") || ffmpegPath.endsWith(".js") || ffmpegPath.endsWith(".cjs");
    const cmd = isNodeScript ? process.execPath : ffmpegPath;
    const spawnArgs = isNodeScript ? [ffmpegPath, ...args] : args;
    const child = spawn(cmd, spawnArgs, {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => {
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

import fs from "node:fs";
import path from "node:path";

function pathApiFor(filePath: string): path.PlatformPath {
  if (/^[a-zA-Z]:[\\/]/.test(filePath) || filePath.includes("\\")) {
    return path.win32;
  }
  return path;
}

/** Cesta k `.txt` vedle zdrojového audio (stejná složka, stem bez přípony). */
export function transcriptPathBesideAudio(sourceAudioPath: string): string {
  const p = pathApiFor(sourceAudioPath);
  const dir = p.dirname(sourceAudioPath);
  const base = p.basename(sourceAudioPath);
  const stem = base.replace(/\.[^.]+$/, "");
  return p.join(dir, `${stem}.txt`);
}

export type FinalizeTranscriptInput = {
  transcriptPath?: string;
  transcript: string;
};

export type FinalizeTranscriptResult = {
  transcriptPath: string;
  transcript: string;
};

/**
 * Zkopíruje přepis vedle původní nahrávky (např. po přepisu z dočasného WAV v cache).
 * Pokud už je výstup na cílové cestě, jen normalizuje návratové hodnoty.
 */
export function finalizeTranscriptBesideSource(
  sourceAudioPath: string,
  produced: FinalizeTranscriptInput
): FinalizeTranscriptResult {
  const finalPath = transcriptPathBesideAudio(sourceAudioPath);
  const producedPath = produced.transcriptPath?.trim();

  if (
    producedPath &&
    path.resolve(producedPath) === path.resolve(finalPath) &&
    fs.existsSync(finalPath)
  ) {
    const text = fs.readFileSync(finalPath, "utf8").trim();
    return { transcriptPath: finalPath, transcript: text || produced.transcript.trim() };
  }

  let content = produced.transcript.trim();
  if (producedPath && fs.existsSync(producedPath)) {
    content = fs.readFileSync(producedPath, "utf8").trim();
  }

  fs.mkdirSync(path.dirname(finalPath), { recursive: true });
  const payload = content.length > 0 ? `${content}\n` : "";
  fs.writeFileSync(finalPath, payload, "utf8");

  return { transcriptPath: finalPath, transcript: content };
}

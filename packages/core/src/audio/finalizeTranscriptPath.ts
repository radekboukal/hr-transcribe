import fs from "node:fs";
import path from "node:path";

/** Cesta k `.txt` vedle zdrojového audio (stejná složka, stem bez přípony). */
export function transcriptPathBesideAudio(sourceAudioPath: string): string {
  const dir = path.dirname(sourceAudioPath);
  const base = path.basename(sourceAudioPath);
  const stem = base.replace(/\.[^.]+$/, "");
  return path.join(dir, `${stem}.txt`);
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

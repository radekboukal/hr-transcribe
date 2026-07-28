import fs from "node:fs";
import path from "node:path";
import { probeAudioInput, type AudioProbeResult } from "./probeAudioInput.js";

/** Přípony akceptované aplikací (whisper.cpp + miniaudio; WAV je nejspolehlivý). */
export const SUPPORTED_AUDIO_EXTENSIONS = [
  "wav",
  "mp3",
  "m4a",
  "aac",
  "ogg",
  "opus",
  "flac",
  "webm",
  "caf",
  "3gp",
  "amr",
  "aif",
  "aiff",
  "mp4",
  "wma",
] as const;

export type SupportedAudioExtension = (typeof SUPPORTED_AUDIO_EXTENSIONS)[number];

export type AudioInputValidationCode = "missing" | "unsupported" | "empty_path";

export type AudioInputValidationResult =
  | { ok: true; extension: SupportedAudioExtension }
  | { ok: false; code: AudioInputValidationCode; message: string };

export type AudioInputValidationAsyncResult =
  | {
      ok: true;
      extension: SupportedAudioExtension;
      probe: AudioProbeResult;
      warning?: string;
    }
  | { ok: false; code: AudioInputValidationCode; message: string };

export function formatSupportedAudioExtensionsList(): string {
  return SUPPORTED_AUDIO_EXTENSIONS.join(", ");
}

export function getAudioFileExtension(filePath: string): string | null {
  const base = path.basename(filePath);
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return null;
  return base.slice(dot + 1).toLowerCase();
}

function isSupportedExtension(ext: string): ext is SupportedAudioExtension {
  return (SUPPORTED_AUDIO_EXTENSIONS as readonly string[]).includes(ext);
}

export function validateAudioInputSync(filePath: string): AudioInputValidationResult {
  const trimmed = filePath.trim();
  if (!trimmed) {
    return {
      ok: false,
      code: "empty_path",
      message: "Nejprve vyberte nebo přetáhněte audio soubor.",
    };
  }

  const ext = getAudioFileExtension(trimmed);
  if (!ext || !isSupportedExtension(ext)) {
    const shown = ext ? `.${ext}` : "bez přípony";
    return {
      ok: false,
      code: "unsupported",
      message: `Formát ${shown} není podporovaný. Použijte jeden z těchto formátů: ${formatSupportedAudioExtensionsList()}.`,
    };
  }

  if (!fs.existsSync(trimmed)) {
    return {
      ok: false,
      code: "missing",
      message: "Soubor neexistuje nebo není dostupný. Vyberte soubor znovu.",
    };
  }

  return { ok: true, extension: ext };
}

export function assertValidAudioInput(filePath: string): SupportedAudioExtension {
  const result = validateAudioInputSync(filePath);
  if (!result.ok) {
    throw new Error(result.message);
  }
  return result.extension;
}

export async function validateAudioInputAsync(
  filePath: string
): Promise<AudioInputValidationAsyncResult> {
  const sync = validateAudioInputSync(filePath);
  if (!sync.ok) return sync;

  const probe = await probeAudioInput(filePath);
  if (!probe.readable) {
    return {
      ok: false,
      code: "unsupported",
      message: `Soubor nelze přečíst jako audio. Použijte podporovaný formát (${formatSupportedAudioExtensionsList()}) nebo převod na WAV.`,
    };
  }

  let warning: string | undefined;
  if (probe.extensionMismatch && probe.mismatchDetail) {
    warning = `${probe.mismatchDetail} Přepis může selhat — doporučujeme převod na WAV.`;
  }

  return { ok: true, extension: sync.extension, probe, warning };
}

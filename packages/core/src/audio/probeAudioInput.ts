import { parseFile } from "music-metadata";
import { getAudioFileExtension } from "./audioInputValidation.js";

export type AudioProbeResult = {
  readable: boolean;
  durationSec: number | null;
  container: string | null;
  codec: string | null;
  lossless: boolean | null;
  extension: string | null;
  detectedFormatLabel: string | null;
  extensionMismatch: boolean;
  mismatchDetail: string | null;
};

function normalizeCodec(codec: string | undefined): string {
  return (codec ?? "").toUpperCase();
}

function extensionMatchesContent(
  extension: string | null,
  container: string | null,
  codec: string | null
): { mismatch: boolean; detail: string | null } {
  if (!extension) return { mismatch: false, detail: null };
  const c = normalizeCodec(codec ?? undefined);
  const cont = (container ?? "").toLowerCase();

  if (extension === "mp3") {
    if (c.includes("AAC") || cont.includes("mp4") || cont.includes("m4a") || cont === "isom") {
      return {
        mismatch: true,
        detail: `Soubor má příponu .mp3, ale obsah vypadá jako ${codec ?? container ?? "AAC/MPEG-4"}.`,
      };
    }
    if (c && !c.includes("MPEG") && !c.includes("MP3")) {
      return { mismatch: true, detail: `Soubor má příponu .mp3, ale detekovaný kodek je ${codec}.` };
    }
  }

  if (extension === "wav" && c && !c.includes("PCM") && !c.includes("WAV")) {
    return { mismatch: true, detail: `Soubor má příponu .wav, ale detekovaný kodek je ${codec}.` };
  }

  if (extension === "m4a" && c.includes("MPEG") && c.includes("LAYER")) {
    return { mismatch: true, detail: "Soubor má příponu .m4a, ale obsah vypadá jako MP3." };
  }

  return { mismatch: false, detail: null };
}

export async function probeAudioInput(filePath: string): Promise<AudioProbeResult> {
  const extension = getAudioFileExtension(filePath);
  try {
    const meta = await parseFile(filePath);
    const duration = meta.format.duration;
    const durationSec =
      duration != null && Number.isFinite(duration) && duration > 0 ? duration : null;
    const container = meta.format.container ?? meta.format.codec ?? null;
    const codec = meta.format.codec ?? null;
    const lossless = meta.format.lossless ?? null;
    const detectedFormatLabel =
      [container, codec].filter(Boolean).join(" / ") || null;
    const { mismatch, detail } = extensionMatchesContent(extension, container, codec);
    const readable = durationSec != null || Boolean(codec || container);

    return {
      readable,
      durationSec,
      container,
      codec,
      lossless,
      extension,
      detectedFormatLabel,
      extensionMismatch: mismatch,
      mismatchDetail: detail,
    };
  } catch {
    return {
      readable: false,
      durationSec: null,
      container: null,
      codec: null,
      lossless: null,
      extension,
      detectedFormatLabel: null,
      extensionMismatch: false,
      mismatchDetail: null,
    };
  }
}

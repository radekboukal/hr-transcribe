/**
 * Loudness normalization applied while transcoding to whisper's 16 kHz mono WAV.
 * Interview recordings from phones, Teams or handheld recorders routinely sit
 * 15–20 dB below optimum, which measurably degrades whisper accuracy.
 */

export type AudioNormalization = "off" | "loudnorm" | "speechnorm";

export const DEFAULT_AUDIO_NORMALIZATION: AudioNormalization = "loudnorm";

export const AUDIO_NORMALIZATION_OPTIONS: ReadonlyArray<{
  id: AudioNormalization;
  label: string;
  description: string;
}> = [
  {
    id: "loudnorm",
    label: "Vyrovnat hlasitost (doporučeno)",
    description:
      "EBU R128 na −16 LUFS. Nejspolehlivější u tichých nahrávek z telefonu nebo Teams.",
  },
  {
    id: "speechnorm",
    label: "Zesílit řeč",
    description:
      "Filtr speechnorm — rychlejší, agresivnější u velmi tiché nebo nevyrovnané řeči.",
  },
  {
    id: "off",
    label: "Neupravovat",
    description: "Ponechá původní hlasitost. Použijte u již zpracovaných nahrávek.",
  },
];

const FILTERS: Record<Exclude<AudioNormalization, "off">, string> = {
  loudnorm: "loudnorm=I=-16:TP=-1.5:LRA=11",
  speechnorm: "speechnorm=e=12.5:r=0.0001:l=1",
};

export function normalizeAudioNormalization(value: unknown): AudioNormalization {
  return value === "off" || value === "loudnorm" || value === "speechnorm"
    ? value
    : DEFAULT_AUDIO_NORMALIZATION;
}

export function audioNormalizationFilter(mode: AudioNormalization): string | null {
  return mode === "off" ? null : FILTERS[mode];
}

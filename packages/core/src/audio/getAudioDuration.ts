import { parseFile } from "music-metadata";

export async function getAudioDurationSeconds(audioPath: string): Promise<number | null> {
  try {
    const meta = await parseFile(audioPath);
    const duration = meta.format.duration;
    if (duration != null && Number.isFinite(duration) && duration > 0) {
      return duration;
    }
  } catch {
    return null;
  }
  return null;
}

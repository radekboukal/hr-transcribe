function timestampToSeconds(h: string, m: string, s: string, frac: string): number {
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(frac) / 1000;
}

/** Parse segment end time from whisper.cpp stderr lines like `[00:00:01.000 --> 00:00:05.500]`. */
export function parseSegmentEndSeconds(line: string): number | null {
  const m = line.match(
    /\d{2}:\d{2}:\d{2}\.\d+\s*-->\s*(\d{2}):(\d{2}):(\d{2})\.(\d+)/
  );
  if (!m) return null;
  return timestampToSeconds(m[1], m[2], m[3], m[4]);
}

export function parsePercentFromLine(line: string): number | null {
  const m = line.match(/(\d{1,3})\s*%/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(100, Math.max(0, n));
}

export function percentFromProcessedAudio(
  processedSec: number,
  totalDurationSec: number
): number | null {
  if (totalDurationSec <= 0 || processedSec <= 0) return null;
  return Math.min(100, Math.max(0, Math.round((processedSec / totalDurationSec) * 100)));
}

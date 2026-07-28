const SPEAKER_TURN_TAG = "[SPEAKER_TURN]";
const TIMESTAMP_PREFIX =
  /^\s*\[\d{2}:\d{2}:\d{2}\.\d{3}\s*-->\s*\d{2}:\d{2}:\d{2}\.\d{3}\]\s*/;

export type TinyDiarizeJsonSegment = {
  text?: string;
  speaker_turn_next?: boolean;
};

export function parseWhisperJsonSegments(json: unknown): TinyDiarizeJsonSegment[] | undefined {
  if (Array.isArray(json)) {
    return json as TinyDiarizeJsonSegment[];
  }
  if (json && typeof json === "object") {
    const obj = json as Record<string, unknown>;
    if (Array.isArray(obj.transcription)) {
      return obj.transcription as TinyDiarizeJsonSegment[];
    }
    if (Array.isArray(obj.segments)) {
      return obj.segments as TinyDiarizeJsonSegment[];
    }
  }
  return undefined;
}

export function formatTinyDiarizeTranscript(input: {
  rawText: string;
  jsonSegments?: TinyDiarizeJsonSegment[];
}): string {
  if (input.jsonSegments?.length) {
    return formatFromJsonSegments(input.jsonSegments);
  }
  return formatFromRawText(input.rawText);
}

function formatFromJsonSegments(segments: TinyDiarizeJsonSegment[]): string {
  let speaker = 1;
  const lines: string[] = [];
  for (const seg of segments) {
    const text = (seg.text ?? "").replace(SPEAKER_TURN_TAG, "").trim();
    if (!text) continue;
    lines.push(`Speaker ${speaker}: ${text}`);
    if (seg.speaker_turn_next) speaker += 1;
  }
  return lines.join("\n\n");
}

function formatFromRawText(raw: string): string {
  let speaker = 1;
  const lines: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    let text = line.trim();
    if (!text) continue;
    text = text.replace(TIMESTAMP_PREFIX, "");
    const turnNext = text.includes(SPEAKER_TURN_TAG);
    text = text.replace(SPEAKER_TURN_TAG, "").trim();
    if (!text) continue;
    lines.push(`Speaker ${speaker}: ${text}`);
    if (turnNext) speaker += 1;
  }
  return lines.join("\n\n");
}

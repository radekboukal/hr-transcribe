/** Volitelná poznámka z UI na začátek uloženého přepisu (.txt). */
export function prependAiNoteToTranscript(speechTranscript: string, aiNote: string): string {
  const note = aiNote.trim();
  const speech = speechTranscript.trim();
  if (!note) return speech;
  if (!speech) return note;
  return `${note}\n\n${speech}`;
}

/** Thrown when the user stops an in-flight transcribe job. */
export class TranscribeCancelledError extends Error {
  override readonly name = "TranscribeCancelledError";

  constructor(message = "Přepis byl zastaven.") {
    super(message);
  }
}

/** Whisper finished without a usable transcript file or text. */
export class TranscriptionEmptyError extends Error {
  override readonly name = "TranscriptionEmptyError";

  constructor(
    message = "TRANSCRIPTION_EMPTY: Přepis se nevytvořil — whisper.cpp nenačetl audio nebo výstup je prázdný."
  ) {
    super(message);
  }
}

export function isTranscriptionEmptyError(err: unknown): boolean {
  return err instanceof TranscriptionEmptyError || /TRANSCRIPTION_EMPTY:/i.test(String(err));
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new TranscribeCancelledError();
  }
}

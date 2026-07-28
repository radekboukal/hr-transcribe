import fs from "node:fs";
import { TranscribeCancelledError } from "@hr-transcribe/core";
import type { TranscribeOptions, TranscribeResult } from "./SttBackend.js";
import type { SttBackend } from "./SttBackend.js";

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new TranscribeCancelledError());
      return;
    }
    const timer = setTimeout(resolve, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new TranscribeCancelledError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    timer.unref?.();
  });
}

/** Dev/test backend without whisper.cpp packs. */
export class MockSttBackend implements SttBackend {
  readonly id = "mock";
  constructor(private readonly sampleText = "Mock transcript.") {}

  async ensureReady(_opts: TranscribeOptions): Promise<void> {}

  async transcribe(_audioPath: string, opts: TranscribeOptions): Promise<TranscribeResult> {
    const startedAt = Date.now();
    const steps = [
      { percent: null as number | null, message: "Spouštím přepis (test)…" },
      { percent: 25, message: "Přepis… 25 %" },
      { percent: 60, message: "Přepis… 60 %" },
      { percent: 100, message: "Přepis dokončen" },
    ];
    for (const step of steps) {
      await sleep(400, opts.signal);
      opts.onProgress?.({
        phase: step.percent === 100 ? "done" : "transcribing",
        percent: step.percent,
        elapsedMs: Date.now() - startedAt,
        etaMs: step.percent != null && step.percent < 100 ? 1200 : 0,
        message: step.message,
      });
    }
    const txtPath = `${_audioPath.replace(/\.[^.]+$/, "")}.txt`;
    fs.writeFileSync(txtPath, this.sampleText, "utf8");
    return {
      transcript: this.sampleText,
      transcriptPath: txtPath,
      language: opts.language,
      profileId: opts.profileId,
    };
  }
}

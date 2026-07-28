import type { TranscribeOptions, TranscribeResult } from "./SttBackend.js";
import type { SttBackend } from "./SttBackend.js";
/** Dev/test backend without whisper.cpp packs. */
export declare class MockSttBackend implements SttBackend {
    private readonly sampleText;
    readonly id = "mock";
    constructor(sampleText?: string);
    ensureReady(_opts: TranscribeOptions): Promise<void>;
    transcribe(_audioPath: string, opts: TranscribeOptions): Promise<TranscribeResult>;
}
//# sourceMappingURL=MockSttBackend.d.ts.map
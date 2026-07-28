import type { LanguageCode, TranscribeOptions, TranscribeResult } from "@hr-transcribe/core";
export interface SttBackend {
    id: string;
    ensureReady(opts: TranscribeOptions): Promise<void>;
    transcribe(audioPath: string, opts: TranscribeOptions): Promise<TranscribeResult>;
}
export type { TranscribeOptions, TranscribeResult, LanguageCode };
//# sourceMappingURL=SttBackend.d.ts.map
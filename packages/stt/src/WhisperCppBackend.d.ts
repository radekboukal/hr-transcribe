import { type Registry } from "@hr-transcribe/artifacts";
import type { TranscribeOptions, TranscribeResult } from "./SttBackend.js";
import type { SttBackend } from "./SttBackend.js";
export interface WhisperCppBackendOptions {
    registry: Registry;
    registryPath?: string;
    /** Override whisper.cpp binary (for tests). */
    binaryPath?: string;
    fetchImpl?: typeof fetch;
}
export declare class WhisperCppBackend implements SttBackend {
    private readonly options;
    readonly id = "whisper-cpp";
    private packDir;
    private modelPath;
    constructor(options: WhisperCppBackendOptions);
    ensureReady(opts: TranscribeOptions): Promise<void>;
    transcribe(audioPath: string, opts: TranscribeOptions): Promise<TranscribeResult>;
}
//# sourceMappingURL=WhisperCppBackend.d.ts.map
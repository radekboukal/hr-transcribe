import type { LanguageCode, TranscribeResult } from "./types.js";
export interface SttBackendLike {
    id: string;
    ensureReady(opts: {
        language: LanguageCode;
        packId: string;
        modelId: string;
        profileId: string;
        userDataDir: string;
        threads?: number | null;
        extraArgs?: string[];
    }): Promise<void>;
    transcribe(audioPath: string, opts: {
        language: LanguageCode;
        packId: string;
        modelId: string;
        profileId: string;
        userDataDir: string;
        threads?: number | null;
        extraArgs?: string[];
    }): Promise<TranscribeResult>;
}
export interface RunTranscribeJobInput {
    audioPath: string;
    language: LanguageCode;
    profileOverrideId?: string;
    userDataDir: string;
    profilesDir: string;
    promptsDir: string;
    backend: SttBackendLike;
    templateSection?: string;
}
export declare function runTranscribeJob(input: RunTranscribeJobInput): Promise<TranscribeResult & {
    promptFilled: string;
}>;
//# sourceMappingURL=transcribeJob.d.ts.map
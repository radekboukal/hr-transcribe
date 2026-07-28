import { type Registry } from "./registry.js";
export type FetchImpl = typeof fetch;
export interface EnsureArtifactInput {
    id: string;
    kind: "pack" | "model";
    registry: Registry;
    userDataDir: string;
    fetchImpl?: FetchImpl;
    importPath?: string;
    skipShaVerify?: boolean;
}
export declare function ensureArtifact(input: EnsureArtifactInput): Promise<{
    localPath: string;
}>;
//# sourceMappingURL=ensureArtifact.d.ts.map
export interface ArtifactEntry {
    releaseTag: string;
    asset: string;
    sha256: string;
}
export interface Registry {
    baseUrl: string;
    source: string;
    publicFallbackEnabled: boolean;
    packs: Record<string, ArtifactEntry>;
    models: Record<string, ArtifactEntry>;
}
export declare function loadRegistry(registryPath: string): Registry;
export declare function getArtifactEntry(registry: Registry, id: string, kind: "pack" | "model"): ArtifactEntry;
export declare function releaseAssetUrl(registry: Registry, entry: ArtifactEntry): string;
//# sourceMappingURL=registry.d.ts.map
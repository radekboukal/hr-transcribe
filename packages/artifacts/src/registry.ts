import fs from "node:fs";

export interface ArtifactUpstream {
  url?: string;
  sha256?: string;
  note?: string;
  mirrorHint?: string;
}

export interface ArtifactEntry {
  releaseTag: string;
  asset: string;
  sha256: string;
  /** GitHub repo URL for this artifact only (default: registry.baseUrl). */
  baseUrl?: string;
  /** Full URL (e.g. Hugging Face); overrides GitHub release path when used alone. */
  downloadUrl?: string;
  /** Official / trusted source used when mirror download fails or is not configured. */
  upstream?: ArtifactUpstream;
}

const UNCONFIGURED_MIRROR_PATTERN =
  /YOUR_GITHUB_USER|example\.internal|github\.example/i;

export function isRegistryMirrorConfigured(registry: Registry): boolean {
  const base = registry.baseUrl?.replace(/\/$/, "") ?? "";
  if (!base) return false;
  return !UNCONFIGURED_MIRROR_PATTERN.test(base);
}

/** Primary mirror (GitHub release) then upstream URL from registry. */
export function artifactDownloadCandidates(
  registry: Registry,
  entry: ArtifactEntry
): string[] {
  const urls: string[] = [];

  if (entry.downloadUrl) {
    urls.push(entry.downloadUrl);
  } else if (isRegistryMirrorConfigured(registry)) {
    urls.push(releaseAssetUrl(registry, entry));
  }

  const upstreamUrl = entry.upstream?.url;
  if (upstreamUrl && !urls.includes(upstreamUrl)) {
    urls.push(upstreamUrl);
  }

  return urls;
}

export interface Registry {
  baseUrl: string;
  source: string;
  publicFallbackEnabled: boolean;
  packs: Record<string, ArtifactEntry>;
  models: Record<string, ArtifactEntry>;
}

export function loadRegistry(registryPath: string): Registry {
  const raw = JSON.parse(fs.readFileSync(registryPath, "utf8")) as Registry;
  if (!raw.baseUrl || !raw.packs || !raw.models) {
    throw new Error("Invalid registry.json shape");
  }
  return raw;
}

export function getArtifactEntry(
  registry: Registry,
  id: string,
  kind: "pack" | "model"
): ArtifactEntry {
  const map = kind === "pack" ? registry.packs : registry.models;
  const entry = map[id];
  if (!entry) throw new Error(`Unknown ${kind} id: ${id}`);
  return entry;
}

export function releaseAssetUrl(registry: Registry, entry: ArtifactEntry): string {
  if (entry.downloadUrl) return entry.downloadUrl;
  const base = (entry.baseUrl ?? registry.baseUrl).replace(/\/$/, "");
  return `${base}/releases/download/${entry.releaseTag}/${entry.asset}`;
}

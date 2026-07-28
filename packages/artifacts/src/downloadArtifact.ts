import type { ArtifactEntry } from "./registry.js";
import { sha256Buffer } from "./sha256.js";

export type FetchImpl = typeof fetch;

function expectedSha256(entry: ArtifactEntry): string | null {
  if (entry.sha256 === "REPLACE_AFTER_BUILD") return null;
  const upstreamSha = entry.upstream?.sha256;
  if (upstreamSha && upstreamSha !== "REPLACE_AFTER_BUILD") return upstreamSha;
  return entry.sha256;
}

export async function downloadArtifactBuffer(
  urls: string[],
  entry: ArtifactEntry,
  fetchImpl: FetchImpl
): Promise<Buffer> {
  if (urls.length === 0) {
    const hint = entry.upstream?.note;
    throw new Error(
      hint
        ? `No download URL for artifact: ${hint}`
        : "No download URL configured for artifact"
    );
  }

  const expected = expectedSha256(entry);
  const errors: string[] = [];

  for (const url of urls) {
    try {
      const res = await fetchImpl(url);
      if (!res.ok) {
        errors.push(`${res.status} ${url}`);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (expected) {
        const actual = sha256Buffer(buf);
        if (actual.toLowerCase() !== expected.toLowerCase()) {
          errors.push(`SHA256 mismatch ${url}`);
          continue;
        }
      }
      return buf;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${url}: ${msg}`);
    }
  }

  throw new Error(`Download failed (${errors.length} attempts): ${errors.join("; ")}`);
}

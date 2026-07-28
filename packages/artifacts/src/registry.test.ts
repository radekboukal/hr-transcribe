import { describe, expect, it } from "vitest";
import {
  artifactDownloadCandidates,
  isRegistryMirrorConfigured,
  loadRegistry,
  type ArtifactEntry,
  type Registry,
} from "./registry.js";
import path from "node:path";

const baseRegistry: Registry = {
  baseUrl: "https://github.com/acme/hr-transcribe-artifacts",
  source: "internal-github-releases",
  publicFallbackEnabled: false,
  packs: {},
  models: {},
};

const entry: ArtifactEntry = {
  releaseTag: "runtime-v1",
  asset: "whisper-win-x64-cpu.zip",
  sha256: "abc",
  upstream: {
    url: "https://github.com/ggml-org/whisper.cpp/releases/download/v1.9.1/whisper-bin-x64.zip",
  },
};

describe("isRegistryMirrorConfigured", () => {
  it("returns false for placeholder baseUrl", () => {
    expect(
      isRegistryMirrorConfigured({
        ...baseRegistry,
        baseUrl: "https://github.com/YOUR_GITHUB_USER/hr-transcribe-artifacts",
      })
    ).toBe(false);
  });

  it("returns true for real baseUrl", () => {
    expect(isRegistryMirrorConfigured(baseRegistry)).toBe(true);
  });
});

describe("artifactDownloadCandidates", () => {
  it("orders mirror before upstream when mirror is configured", () => {
    const urls = artifactDownloadCandidates(baseRegistry, entry);
    expect(urls).toEqual([
      "https://github.com/acme/hr-transcribe-artifacts/releases/download/runtime-v1/whisper-win-x64-cpu.zip",
      entry.upstream!.url,
    ]);
  });

  it("uses only upstream when mirror is not configured", () => {
    const urls = artifactDownloadCandidates(
      {
        ...baseRegistry,
        baseUrl: "https://github.com/YOUR_GITHUB_USER/hr-transcribe-artifacts",
      },
      entry
    );
    expect(urls).toEqual([entry.upstream!.url]);
  });

  it("prefers entry.downloadUrl when set", () => {
    const direct: ArtifactEntry = {
      ...entry,
      downloadUrl: "https://example.com/direct.bin",
    };
    const urls = artifactDownloadCandidates(baseRegistry, direct);
    expect(urls[0]).toBe("https://example.com/direct.bin");
    expect(urls).toContain(entry.upstream!.url);
  });

  it("ffmpeg-win has upstream when mirror is placeholder", () => {
    const registryPath = path.resolve(import.meta.dirname, "../../../config/registry.json");
    const registry = loadRegistry(registryPath);
    const pack = registry.packs["ffmpeg-win-x64-cpu"];
    const urls = artifactDownloadCandidates(
      {
        ...registry,
        baseUrl: "https://github.com/YOUR_GITHUB_USER/hr-transcribe-artifacts",
      },
      pack
    );
    expect(urls.length).toBe(1);
    expect(urls[0]).toContain("BtbN/FFmpeg-Builds");
  });
});

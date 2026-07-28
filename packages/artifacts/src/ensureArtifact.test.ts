import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import AdmZip from "adm-zip";
import { describe, expect, it } from "vitest";
import { ensureArtifact, isArtifactInstalled } from "./ensureArtifact.js";
import { loadRegistry } from "./registry.js";
import { sha256Buffer } from "./sha256.js";

describe("ensureArtifact", () => {
  it("imports zip into userDataDir when sha256 matches", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-artifact-"));
    const payload = "fixture-pack";
    const zipPath = path.join(tmp, "pack.zip");
    const zip = new AdmZip();
    zip.addFile("main", Buffer.from(payload));
    zip.writeZip(zipPath);
    const zipBuf = fs.readFileSync(zipPath);
    const sha = sha256Buffer(zipBuf);

    const registry = {
      baseUrl: "https://example.invalid",
      source: "internal-github-releases",
      publicFallbackEnabled: false,
      packs: {
        "test-pack": {
          releaseTag: "t",
          asset: "pack.zip",
          sha256: sha,
        },
      },
      models: {},
    };

    const userData = path.join(tmp, "user");
    const { localPath } = await ensureArtifact({
      id: "test-pack",
      kind: "pack",
      registry,
      userDataDir: userData,
      importPath: zipPath,
    });

    expect(fs.existsSync(path.join(localPath, "main"))).toBe(true);
    expect(isArtifactInstalled(userData, "pack", "test-pack")).toBe(true);
    expect(isArtifactInstalled(userData, "pack", "missing")).toBe(false);

    await expect(
      ensureArtifact({
        id: "test-pack",
        kind: "pack",
        registry: {
          ...registry,
          packs: {
            "test-pack": { ...registry.packs["test-pack"], sha256: "0".repeat(64) },
          },
        },
        userDataDir: path.join(tmp, "user2"),
        importPath: zipPath,
      })
    ).rejects.toThrow(/SHA256/);
  });

  it("loads registry fixture from repo", () => {
    const registryPath = path.resolve(import.meta.dirname, "../../../config/registry.json");
    const reg = loadRegistry(registryPath);
    expect(reg.packs["whisper-darwin-arm64-metal"]).toBeDefined();
  });
});

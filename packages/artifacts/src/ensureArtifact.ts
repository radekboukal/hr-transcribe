import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import AdmZip from "adm-zip";
import { downloadArtifactBuffer, type FetchImpl } from "./downloadArtifact.js";
import {
  artifactDownloadCandidates,
  getArtifactEntry,
  type Registry,
} from "./registry.js";
import { sha256File } from "./sha256.js";

export type { FetchImpl };

export interface ArtifactLogger {
  info(message: string, extra?: Record<string, unknown>): void;
  warn?(message: string, extra?: Record<string, unknown>): void;
  error(message: string, extra?: Record<string, unknown>): void;
}

export interface EnsureArtifactInput {
  id: string;
  kind: "pack" | "model";
  registry: Registry;
  userDataDir: string;
  fetchImpl?: FetchImpl;
  importPath?: string;
  skipShaVerify?: boolean;
  logger?: ArtifactLogger;
}

export function getArtifactStorageDirs(userDataDir: string): {
  runtimePacksDir: string;
  modelsDir: string;
  downloadCacheDir: string;
} {
  return {
    runtimePacksDir: path.join(userDataDir, "runtime-packs"),
    modelsDir: path.join(userDataDir, "models"),
    downloadCacheDir: path.join(userDataDir, ".cache"),
  };
}

function artifactRoot(userDataDir: string, kind: "pack" | "model"): string {
  return path.join(userDataDir, kind === "pack" ? "runtime-packs" : "models");
}

function markerPath(root: string, id: string): string {
  return path.join(root, id, ".installed");
}

function isInstalled(root: string, id: string): string | null {
  const dir = path.join(root, id);
  const marker = markerPath(root, id);
  if (fs.existsSync(marker)) return dir;
  return null;
}

export function isArtifactInstalled(
  userDataDir: string,
  kind: "pack" | "model",
  id: string
): boolean {
  const root = artifactRoot(userDataDir, kind);
  return isInstalled(root, id) !== null;
}

export function getArtifactInstallPath(
  userDataDir: string,
  kind: "pack" | "model",
  id: string
): string | null {
  const root = artifactRoot(userDataDir, kind);
  return isInstalled(root, id);
}

function verifyExpectedSha(filePath: string, expected: string, skip: boolean): Promise<void> {
  if (skip || expected === "REPLACE_AFTER_BUILD") return Promise.resolve();
  return sha256File(filePath).then((actual) => {
    if (actual.toLowerCase() !== expected.toLowerCase()) {
      throw new Error(`SHA256 mismatch for ${filePath}`);
    }
  });
}

function extractZip(zipPath: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  const zip = new AdmZip(zipPath);
  zip.extractAllTo(destDir, true);
}

function extractTarGz(archivePath: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  const result = spawnSync("tar", ["-xzf", archivePath, "-C", destDir], {
    stdio: "pipe",
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(
      `Failed to extract ${archivePath}: ${result.stderr?.trim() || result.status}`
    );
  }
}

function extractTarXz(archivePath: string, destDir: string): void {
  fs.mkdirSync(destDir, { recursive: true });
  const result = spawnSync("tar", ["-xJf", archivePath, "-C", destDir], {
    stdio: "pipe",
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(
      `Failed to extract ${archivePath}: ${result.stderr?.trim() || result.status}`
    );
  }
}

async function installFromFile(
  filePath: string,
  id: string,
  kind: "pack" | "model",
  userDataDir: string,
  expectedSha: string,
  skipShaVerify?: boolean
): Promise<{ localPath: string }> {
  await verifyExpectedSha(filePath, expectedSha, skipShaVerify ?? false);
  const root = artifactRoot(userDataDir, kind);
  const dest = path.join(root, id);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });

  if (filePath.toLowerCase().endsWith(".zip")) {
    extractZip(filePath, dest);
  } else if (filePath.toLowerCase().endsWith(".tar.gz") || filePath.toLowerCase().endsWith(".tgz")) {
    if (kind !== "pack") {
      throw new Error("Model import must be a .bin file");
    }
    extractTarGz(filePath, dest);
  } else if (filePath.toLowerCase().endsWith(".tar.xz")) {
    if (kind !== "pack") {
      throw new Error("Model import must be a .bin file");
    }
    extractTarXz(filePath, dest);
  } else if (kind === "model") {
    fs.copyFileSync(filePath, path.join(dest, path.basename(filePath)));
  } else {
    throw new Error("Pack import must be a .zip, .tar.gz, or .tar.xz archive");
  }
  fs.writeFileSync(markerPath(root, id), new Date().toISOString(), "utf8");
  return { localPath: dest };
}

export async function ensureArtifact(input: EnsureArtifactInput): Promise<{ localPath: string }> {
  const log = input.logger;
  const entry = getArtifactEntry(input.registry, input.id, input.kind);
  const root = artifactRoot(input.userDataDir, input.kind);
  const existing = isInstalled(root, input.id);
  if (existing) {
    log?.info("Artifact already installed", { kind: input.kind, id: input.id, path: existing });
    return { localPath: existing };
  }

  log?.info("Ensuring artifact", {
    kind: input.kind,
    id: input.id,
    asset: entry.asset,
    destRoot: root,
  });

  if (input.importPath) {
    log?.info("Installing artifact from file", { importPath: input.importPath });
    return installFromFile(
      input.importPath,
      input.id,
      input.kind,
      input.userDataDir,
      entry.sha256,
      input.skipShaVerify
    );
  }

  if (!input.registry.publicFallbackEnabled && input.registry.source !== "internal-github-releases") {
    throw new Error("Artifact download disabled");
  }

  const fetchFn = input.fetchImpl ?? fetch;
  const urls = artifactDownloadCandidates(input.registry, entry);
  log?.info("Downloading artifact", { urlCount: urls.length, urls });
  let buf: Buffer;
  try {
    buf = await downloadArtifactBuffer(urls, entry, fetchFn);
    log?.info("Download finished", { kind: input.kind, id: input.id, bytes: buf.length });
  } catch (err) {
    log?.error("Download failed", {
      kind: input.kind,
      id: input.id,
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }

  const tmp = path.join(input.userDataDir, ".cache", `${input.id}-${entry.asset}`);
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.writeFileSync(tmp, buf);
  log?.info("Cached download", { tmp });

  const installed = await installFromFile(
    tmp,
    input.id,
    input.kind,
    input.userDataDir,
    entry.sha256,
    true
  );
  log?.info("Artifact installed", { kind: input.kind, id: input.id, path: installed.localPath });
  return installed;
}

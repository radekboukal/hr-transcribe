import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** Monorepo root (`hr-transcribe/`). */
export function repoRoot(fromDir = here): string {
  return path.resolve(fromDir, "../../..");
}

export function configDir(fromDir = here): string {
  return path.join(repoRoot(fromDir), "config");
}

export function profilesDir(fromDir = here): string {
  return path.join(configDir(fromDir), "profiles");
}

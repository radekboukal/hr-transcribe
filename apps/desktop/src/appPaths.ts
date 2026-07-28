import path from "node:path";
import { app } from "electron";
import { findAppRootWithConfig } from "./appPaths.logic.js";

/**
 * Monorepo root (config/profiles) in dev, or resources/ when packaged with extraResources.
 */
export function resolveAppRoot(startDir: string): string {
  const packagedResourcesPath = app.isPackaged ? process.resourcesPath : undefined;
  try {
    return findAppRootWithConfig(startDir, packagedResourcesPath);
  } catch {
    throw new Error(
      `Nelze najít config/profiles (hledáno od ${path.resolve(startDir)}). Spusťte z kořene hr-transcribe: npm run dev`
    );
  }
}

import fs from "node:fs";
import path from "node:path";

export function findAppRootWithConfig(
  startDir: string,
  packagedResourcesPath?: string
): string {
  if (packagedResourcesPath) {
    const fromResources = path.join(packagedResourcesPath, "config", "profiles");
    if (fs.existsSync(fromResources)) {
      return packagedResourcesPath;
    }
  }

  let dir = path.resolve(startDir);
  for (let i = 0; i < 12; i++) {
    if (fs.existsSync(path.join(dir, "config", "profiles"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  throw new Error(`Nelze najít config/profiles (hledáno od ${path.resolve(startDir)})`);
}

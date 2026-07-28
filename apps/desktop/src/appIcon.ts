import fs from "node:fs";
import path from "node:path";

import { nativeImage, type NativeImage } from "electron";

/** Window / taskbar icon copied to dist/renderer/assets by the build script. */
export function resolveAppWindowIcon(distDir: string): NativeImage | undefined {
  const iconPath = path.join(distDir, "renderer", "assets", "app-icon.png");
  if (!fs.existsSync(iconPath)) return undefined;
  const img = nativeImage.createFromPath(iconPath);
  return img.isEmpty() ? undefined : img;
}

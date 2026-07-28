import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcRenderer = path.join(root, "src", "renderer");
const destRenderer = path.join(root, "dist", "renderer");

fs.mkdirSync(destRenderer, { recursive: true });
for (const file of [
  "index.html",
  "styles.css",
  "app.js",
  "settings.html",
  "settings.css",
  "settings.js",
  "speakers.html",
  "speakers.js",
  "log.html",
  "log.js",
  "about.html",
  "about.js",
]) {
  fs.copyFileSync(path.join(srcRenderer, file), path.join(destRenderer, file));
}

const assetsDest = path.join(destRenderer, "assets");
const iconSrc = path.join(root, "build", "icon.png");
fs.mkdirSync(assetsDest, { recursive: true });
if (!fs.existsSync(iconSrc)) {
  throw new Error(`Missing app icon: ${iconSrc}`);
}
fs.copyFileSync(iconSrc, path.join(assetsDest, "app-icon.png"));

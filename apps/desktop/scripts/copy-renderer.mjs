import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcRenderer = path.join(root, "src", "renderer");
const destRenderer = path.join(root, "dist", "renderer");

const RENDERER_FILES = [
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
];

const HTML_WITH_STYLES = RENDERER_FILES.filter((f) => f.endsWith(".html"));

/**
 * Inline local stylesheets so packaged Electron windows do not depend on
 * secondary file:// loads (Windows + ASAR can fail to apply linked CSS).
 */
export function inlineLocalStylesheets(html, rendererDir) {
  const linkRe = /<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?>/gi;
  return html.replace(linkRe, (full, href) => {
    if (/^https?:/i.test(href)) return full;
    const cssPath = path.join(rendererDir, href);
    if (!fs.existsSync(cssPath)) {
      throw new Error(`Missing stylesheet ${href} (expected ${cssPath})`);
    }
    const css = fs.readFileSync(cssPath, "utf8");
    return `<style data-inlined-from="${href}">\n${css}\n</style>`;
  });
}

fs.mkdirSync(destRenderer, { recursive: true });
for (const file of RENDERER_FILES) {
  fs.copyFileSync(path.join(srcRenderer, file), path.join(destRenderer, file));
}

for (const htmlFile of HTML_WITH_STYLES) {
  const htmlPath = path.join(destRenderer, htmlFile);
  const original = fs.readFileSync(htmlPath, "utf8");
  const inlined = inlineLocalStylesheets(original, destRenderer);
  fs.writeFileSync(htmlPath, inlined, "utf8");
}

const assetsDest = path.join(destRenderer, "assets");
const iconSrc = path.join(root, "build", "icon.png");
fs.mkdirSync(assetsDest, { recursive: true });
if (!fs.existsSync(iconSrc)) {
  throw new Error(`Missing app icon: ${iconSrc}`);
}
fs.copyFileSync(iconSrc, path.join(assetsDest, "app-icon.png"));

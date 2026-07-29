import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const asar = require("@electron/asar");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const releaseDir = path.join(root, "release");

function findAppAsar(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name === "app.asar") return full;
    if (entry.isDirectory()) {
      const nested = findAppAsar(full);
      if (nested) return nested;
    }
  }
  return null;
}

const asarPath = findAppAsar(releaseDir);
if (!asarPath) {
  console.error(`No app.asar found under ${releaseDir}`);
  process.exit(1);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hr-transcribe-verify-"));
try {
  asar.extractAll(asarPath, tmp);

  const stylesPath = path.join(tmp, "dist", "renderer", "styles.css");
  const settingsPath = path.join(tmp, "dist", "renderer", "settings.html");
  const indexPath = path.join(tmp, "dist", "renderer", "index.html");

  for (const p of [stylesPath, settingsPath, indexPath]) {
    if (!fs.existsSync(p)) {
      throw new Error(`Packaged app missing ${path.relative(tmp, p)} (asar: ${asarPath})`);
    }
  }

  const styles = fs.readFileSync(stylesPath, "utf8");
  if (styles.length < 8000) {
    throw new Error(`dist/renderer/styles.css too small (${styles.length} bytes)`);
  }

  const settingsHtml = fs.readFileSync(settingsPath, "utf8");
  if (!settingsHtml.includes('data-inlined-from="styles.css"')) {
    throw new Error(
      "settings.html must inline styles.css after build (linked file:// CSS is unreliable when packaged)"
    );
  }

  console.log(`OK: renderer assets verified in ${asarPath}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

#!/usr/bin/env node
/**
 * Dev setup: Node version check, npm install, Electron binary.
 * Usage: node scripts/setup.mjs   (from hr-transcribe/)
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(cmd, cwd = root) {
  console.log(`> ${cmd}`);
  execSync(cmd, { cwd, stdio: "inherit" });
}

const major = Number(process.versions.node.split(".")[0]);
if (major < 20) {
  console.error(`Node.js 20+ required (current ${process.version}).`);
  process.exit(1);
}

if (!fs.existsSync(path.join(root, "node_modules"))) {
  run("npm install");
} else {
  console.log("node_modules present — run npm install manually if dependencies changed.");
}

const electronInstall = path.join(root, "node_modules", "electron", "install.js");
if (fs.existsSync(electronInstall)) {
  run(`node "${electronInstall}"`);
}

console.log("\nSetup OK. Next: npm test && npm run dev");

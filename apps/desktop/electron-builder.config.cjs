/** @type {import('electron-builder').Configuration} */

function envTrim(name) {
  const v = process.env[name];
  return typeof v === "string" ? v.trim() : "";
}

for (const name of ["CSC_LINK", "CSC_KEY_PASSWORD"]) {
  if (envTrim(name) === "") {
    delete process.env[name];
  }
}

const macSigning =
  Boolean(envTrim("CSC_LINK")) && Boolean(envTrim("CSC_KEY_PASSWORD"));
const macNotarize =
  macSigning &&
  Boolean(envTrim("APPLE_ID")) &&
  Boolean(envTrim("APPLE_APP_SPECIFIC_PASSWORD")) &&
  Boolean(envTrim("APPLE_TEAM_ID"));

// DMG lze sestavit jen na macOS; z Windows/Linux použijte zip (stejný obsah, jiný obal).
const macTargets =
  process.platform === "darwin"
    ? [{ target: "dmg", arch: ["arm64", "x64"] }]
    : [{ target: "zip", arch: ["arm64", "x64"] }];

module.exports = {
  appId: "com.unicorn.hr-transcribe",
  productName: "HR Přepisovač",
  icon: "build/icon.png",
  electronVersion: "33.4.11",
  directories: { output: "release" },
  // Do not use asarUnpack with npm workspaces: electron-builder resolves
  // @hr-transcribe/* junctions to packages/* (outside apps/desktop, no
  // "node_modules" in the real path) and asarUnpack's getRelativePath throws.
  // Renderer CSS is inlined into HTML at build time (copy-renderer.mjs).
  files: [
    "dist/**/*",
    "package.json",
    "!**/*.d.ts",
    "!**/*.d.ts.map",
    "!**/*.js.map",
    "!**/*.tsbuildinfo",
  ],
  extraResources: [
    { from: "../../config", to: "config", filter: ["**/*"] },
    { from: "../../prompts", to: "prompts", filter: ["**/*"] },
  ],
  mac: {
    category: "public.app-category.productivity",
    target: macTargets,
    identity: macSigning ? undefined : null,
    hardenedRuntime: macSigning,
    gatekeeperAssess: false,
    entitlements: macSigning ? "build/entitlements.mac.plist" : undefined,
    entitlementsInherit: macSigning
      ? "build/entitlements.mac.inherit.plist"
      : undefined,
    notarize: macNotarize,
  },
  win: {
    target: ["nsis", "portable"],
  },
  linux: {
    target: ["AppImage"],
  },
};

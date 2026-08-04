/** @type {import('electron-builder').Configuration} */

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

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

// --- macOS ad-hoc podpis -----------------------------------------------------
// Electron ships prebuilt .app už podepsaný (ad-hoc). Jakmile electron-builder
// bundle přejmenuje, přepíše Info.plist a vloží asar, je původní podpis
// NEPLATNÝ. Neplatný podpis (ne "chybějící") je důvod, proč macOS hlásí
// „Aplikace je poškozena a nelze ji otevřít“ místo běžného „od neznámého
// vývojáře“ — a proč se v Nastavení → Soukromí a zabezpečení NEOBJEVÍ tlačítko
// „Přesto otevřít“. Na Apple Silicon navíc kernel odmítne spustit binárku
// s neplatným podpisem i po `xattr -cr`.
//
// Řešení bez Apple Developer účtu: po zabalení bundle znovu podepsat ad-hoc
// (`codesign --sign -`). Aplikace pak není notarizovaná — uživatel při prvním
// spuštění dostane „Apple nemůže zkontrolovat…“ a v Nastavení → Soukromí
// a zabezpečení už tlačítko „Přesto otevřít“ uvidí.
function codesign(args) {
  const res = spawnSync("codesign", args, { stdio: "inherit" });
  if (res.error) throw res.error;
  return res.status === 0;
}

// Vnořený kód se podepisuje od nejhlubšího; fallback, pokud `--deep` selže.
function nestedCodePaths(appPath) {
  const frameworks = path.join(appPath, "Contents", "Frameworks");
  if (!fs.existsSync(frameworks)) return [];
  const out = [];
  for (const entry of fs.readdirSync(frameworks)) {
    const full = path.join(frameworks, entry);
    if (entry.endsWith(".app")) {
      // Helper apps (GPU, Renderer, Plugin) – nejdřív jejich vnořený kód.
      out.push(...nestedCodePaths(full), full);
    } else if (
      entry.endsWith(".framework") ||
      entry.endsWith(".dylib") ||
      entry.endsWith(".node")
    ) {
      out.push(full);
    }
  }
  return out;
}

function adhocSignMac(context) {
  if (context.electronPlatformName !== "darwin") return;
  // `codesign` existuje jen na macOS – zip build z Windows/Linuxu přeskočíme.
  if (process.platform !== "darwin") return;
  // Pravý Developer ID podpis + notarizaci řeší electron-builder sám.
  if (macSigning) return;

  const appPath = path.join(
    context.appOutDir,
    `${context.packager.appInfo.productFilename}.app`,
  );

  if (!codesign(["--force", "--deep", "--sign", "-", appPath])) {
    for (const nested of nestedCodePaths(appPath)) {
      if (!codesign(["--force", "--sign", "-", nested])) {
        throw new Error(`Ad-hoc podpis selhal: ${nested}`);
      }
    }
    if (!codesign(["--force", "--sign", "-", appPath])) {
      throw new Error(`Ad-hoc podpis selhal: ${appPath}`);
    }
  }

  if (!codesign(["--verify", "--strict", "--verbose=2", appPath])) {
    throw new Error(
      `Ad-hoc podpis se nepodařilo ověřit (build by na macOS hlásil „poškozena“): ${appPath}`,
    );
  }
}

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
  afterPack: adhocSignMac,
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

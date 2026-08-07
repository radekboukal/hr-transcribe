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
//
// POZOR — podpis MUSÍ nést entitlements, jinak aplikace startuje a hned padá
// (EXC_BREAKPOINT/SIGTRAP v `ElectronMain` → V8). Chromium i V8 alokují paměť
// pro JIT přes `mmap(MAP_JIT)`; bez `com.apple.security.cs.allow-jit` to
// jádro (na Apple Silicon s code signing monitorem) odmítne, V8 spadne na
// interní CHECK a proces dostane `brk`. `codesign --deep --sign -` bez
// `--entitlements` entitlements ZAHODÍ — proto se tu podepisuje ručně
// zvnějšku dovnitř, nikoli přes `--deep` (to Apple stejně nedoporučuje).
const MAC_ENTITLEMENTS = path.join(__dirname, "build", "entitlements.mac.plist");
const MAC_ENTITLEMENTS_INHERIT = path.join(
  __dirname,
  "build",
  "entitlements.mac.inherit.plist",
);

function codesign(args) {
  const res = spawnSync("codesign", args, { stdio: "inherit" });
  if (res.error) throw res.error;
  return res.status === 0;
}

function codesignOutput(args) {
  const res = spawnSync("codesign", args, { encoding: "utf8" });
  if (res.error) throw res.error;
  return `${res.stdout || ""}${res.stderr || ""}`;
}

function adhocSignArgs(entitlements, target) {
  return [
    "--force",
    "--sign",
    "-",
    // Ad-hoc podpis nelze opatřit časovou značkou (nemá certifikát).
    "--timestamp=none",
    "--options",
    "runtime",
    "--entitlements",
    entitlements,
    target,
  ];
}

// Mach-O binárky (i FAT) se poznají podle magic čísla – vyhneme se tím
// podepisování datových souborů (snapshoty, .pak, ikony).
function isMachO(filePath) {
  let fd;
  try {
    fd = fs.openSync(filePath, "r");
    const head = Buffer.alloc(4);
    if (fs.readSync(fd, head, 0, 4, 0) < 4) return false;
    const magic = head.readUInt32BE(0);
    return (
      magic === 0xfeedface || // Mach-O 32
      magic === 0xcefaedfe ||
      magic === 0xfeedfacf || // Mach-O 64
      magic === 0xcffaedfe ||
      magic === 0xcafebabe || // FAT
      magic === 0xbebafeca
    );
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

// Veškerý vnořený kód (helper .app, frameworky, dylib, .node, crashpad
// handler). Vrací se od nejhlubšího – codesign vyžaduje toto pořadí, jinak
// vnější podpis okamžitě zneplatní ten vnitřní.
function nestedCodePaths(appPath) {
  const out = [];

  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      // Symlinky (Versions/Current, framework binárka v rootu) se nepodepisují.
      if (entry.isSymbolicLink()) continue;
      if (entry.isFile()) {
        // Zbytek po dřívějším neúspěšném codesignu; je to kopie Mach-O.
        if (entry.name.endsWith(".cstemp")) {
          fs.rmSync(full);
        } else if (isMachO(full)) {
          out.push(full);
        }
        continue;
      }
      if (!entry.isDirectory()) continue;
      walk(full);
      if (entry.name.endsWith(".app") || entry.name.endsWith(".framework")) {
        out.push(full);
      }
    }
  };

  walk(path.join(appPath, "Contents"));

  return out.sort(
    (a, b) => b.split(path.sep).length - a.split(path.sep).length,
  );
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

  for (const nested of nestedCodePaths(appPath)) {
    if (!codesign(adhocSignArgs(MAC_ENTITLEMENTS_INHERIT, nested))) {
      throw new Error(`Ad-hoc podpis selhal: ${nested}`);
    }
  }
  if (!codesign(adhocSignArgs(MAC_ENTITLEMENTS, appPath))) {
    throw new Error(`Ad-hoc podpis selhal: ${appPath}`);
  }

  if (!codesign(["--verify", "--deep", "--strict", "--verbose=2", appPath])) {
    throw new Error(
      `Ad-hoc podpis se nepodařilo ověřit (build by na macOS hlásil „poškozena“): ${appPath}`,
    );
  }

  // Bez allow-jit se aplikace na Apple Silicon spustí a do půl sekundy spadne
  // na SIGTRAP ve V8 – tichý build by problém odhalil až u uživatele.
  const embedded = codesignOutput([
    "--display",
    "--entitlements",
    ":-",
    appPath,
  ]);
  if (!embedded.includes("com.apple.security.cs.allow-jit")) {
    throw new Error(
      `Podepsaný bundle nemá entitlement com.apple.security.cs.allow-jit (V8 by spadl na SIGTRAP): ${appPath}`,
    );
  }
}

// DMG lze sestavit jen na macOS; z Windows/Linux použijte zip (stejný obsah, jiný obal).
const macTargets =
  process.platform === "darwin"
    ? [{ target: "dmg", arch: ["arm64", "x64"] }]
    : [{ target: "zip", arch: ["arm64", "x64"] }];

module.exports = {
  appId: "com.radekboukal.prepisovac",
  productName: "Přepisovač",
  copyright: "© 2026 Radek Boukal",
  icon: "build/icon.png",
  electronVersion: "33.4.11",
  directories: { output: "release" },
  // Do not use asarUnpack with npm workspaces: electron-builder resolves
  // @prepisovac/* junctions to packages/* (outside apps/desktop, no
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

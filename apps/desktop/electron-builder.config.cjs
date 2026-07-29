/** @type {import('electron-builder').Configuration} */

if (process.env.CSC_LINK !== undefined && process.env.CSC_LINK.trim() === "") {
  delete process.env.CSC_LINK;
}
if (process.env.CSC_KEY_PASSWORD !== undefined && process.env.CSC_KEY_PASSWORD.trim() === "") {
  delete process.env.CSC_KEY_PASSWORD;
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
  files: ["dist/**/*", "package.json"],
  extraResources: [
    { from: "../../config", to: "config", filter: ["**/*"] },
    { from: "../../prompts", to: "prompts", filter: ["**/*"] },
  ],
  mac: {
    category: "public.app-category.productivity",
    target: macTargets,
    identity: process.env.CSC_LINK ? undefined : null,
  },
  win: {
    target: ["nsis", "portable"],
  },
  linux: {
    target: ["AppImage"],
  },
};

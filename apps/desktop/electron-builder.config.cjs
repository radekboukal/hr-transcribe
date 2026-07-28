/** @type {import('electron-builder').Configuration} */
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
    { from: "../../config", to: "config" },
    { from: "../../prompts", to: "prompts" },
  ],
  mac: {
    category: "public.app-category.productivity",
    target: macTargets,
  },
  win: {
    target: ["nsis", "portable"],
  },
  linux: {
    target: ["AppImage"],
  },
};

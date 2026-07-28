import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app } from "electron";

export type BackendModeLabel = "whisper" | "mock";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface HrTranscribePackageMeta {
  publisher?: string;
  copyright?: string;
  supportHint?: string;
}

export interface DesktopPackageJson {
  version?: string;
  author?: string;
  description?: string;
  hrTranscribe?: HrTranscribePackageMeta;
}

export interface AppAboutInfo {
  productName: string;
  version: string;
  author: string;
  publisher: string;
  description: string;
  copyright: string;
  supportHint: string;
  appId: string;
  isPackaged: boolean;
  platform: string;
  arch: string;
  electronVersion: string;
  chromeVersion: string;
  backendMode: BackendModeLabel;
}

function loadDesktopPackageJson(): DesktopPackageJson {
  const filePath = path.join(__dirname, "..", "package.json");
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as DesktopPackageJson;
}

export function getAppAboutInfo(backendMode: BackendModeLabel): AppAboutInfo {
  const pkg = loadDesktopPackageJson();
  const hr = pkg.hrTranscribe ?? {};
  const author = typeof pkg.author === "string" ? pkg.author : "—";
  return {
    productName: app.getName(),
    version: app.getVersion(),
    author,
    publisher: hr.publisher ?? author,
    description: pkg.description ?? "",
    copyright: hr.copyright ?? "",
    supportHint:
      hr.supportHint ??
      "Pro problémy použijte Soubor → diagnostický log a kontaktujte IT.",
    appId: "com.unicorn.hr-transcribe",
    isPackaged: app.isPackaged,
    platform: process.platform,
    arch: process.arch,
    electronVersion: process.versions.electron ?? "",
    chromeVersion: process.versions.chrome ?? "",
    backendMode,
  };
}

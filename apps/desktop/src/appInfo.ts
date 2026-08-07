import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app } from "electron";

export type BackendModeLabel = "whisper" | "mock";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface PrepisovacPackageMeta {
  publisher?: string;
  copyright?: string;
  supportHint?: string;
}

export interface DesktopPackageJson {
  version?: string;
  author?: string;
  description?: string;
  homepage?: string;
  prepisovac?: PrepisovacPackageMeta;
}

/**
 * Display name with diacritics. `app.getName()` returns the ASCII `productName`
 * from package.json — that one determines the userData path and must stay ASCII.
 */
export const PRODUCT_NAME = "Přepisovač";

export const APP_ID = "com.radekboukal.prepisovac";

export const PROJECT_URL = "https://github.com/radekboukal/prepisovac";

export interface AppAboutInfo {
  productName: string;
  version: string;
  author: string;
  publisher: string;
  description: string;
  copyright: string;
  supportHint: string;
  projectUrl: string;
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
  const meta = pkg.prepisovac ?? {};
  const author = typeof pkg.author === "string" ? pkg.author : "—";
  return {
    productName: PRODUCT_NAME,
    version: app.getVersion(),
    author,
    publisher: meta.publisher ?? author,
    description: pkg.description ?? "",
    copyright: meta.copyright ?? "",
    supportHint:
      meta.supportHint ??
      "Problém nahlaste jako issue na GitHubu; přiložte Soubor → diagnostický log.",
    projectUrl: pkg.homepage ?? PROJECT_URL,
    appId: APP_ID,
    isPackaged: app.isPackaged,
    platform: process.platform,
    arch: process.arch,
    electronVersion: process.versions.electron ?? "",
    chromeVersion: process.versions.chrome ?? "",
    backendMode,
  };
}

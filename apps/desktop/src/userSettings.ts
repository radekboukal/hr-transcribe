import fs from "node:fs";
import path from "node:path";

export type WhisperThreadsMode = "auto" | "manual";

export interface AppSettings {
  profileOverrideId?: string;
  whisperThreadsMode?: WhisperThreadsMode;
  whisperThreads?: number;
  /** whisper.cpp tinydiarize: přepis s označením Speaker 1…N */
  speakerDiarizationEnabled?: boolean;
}

const SETTINGS_FILE = "settings.json";

export function settingsFilePath(userDataDir: string): string {
  return path.join(userDataDir, SETTINGS_FILE);
}

export function normalizeAppSettings(raw: AppSettings): AppSettings {
  const normalized: AppSettings = {};
  if (raw.profileOverrideId?.trim()) {
    normalized.profileOverrideId = raw.profileOverrideId.trim();
  }
  const mode = raw.whisperThreadsMode === "manual" ? "manual" : "auto";
  normalized.whisperThreadsMode = mode;
  normalized.speakerDiarizationEnabled = raw.speakerDiarizationEnabled === true;
  if (mode === "manual") {
    const n = raw.whisperThreads;
    if (typeof n === "number" && Number.isFinite(n) && n >= 1) {
      normalized.whisperThreads = Math.floor(n);
    } else {
      normalized.whisperThreads = 1;
    }
  }
  return normalized;
}

/** Positive override for manual mode; null when automatic. */
export function whisperThreadsOverrideFromSettings(settings: AppSettings): number | null {
  const normalized = normalizeAppSettings(settings);
  if (normalized.whisperThreadsMode === "manual" && normalized.whisperThreads != null) {
    return normalized.whisperThreads;
  }
  return null;
}

export function readAppSettings(userDataDir: string): AppSettings {
  try {
    const filePath = settingsFilePath(userDataDir);
    if (!fs.existsSync(filePath)) return { whisperThreadsMode: "auto", speakerDiarizationEnabled: false };
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as AppSettings;
    if (raw.profileOverrideId === "") delete raw.profileOverrideId;
    return normalizeAppSettings(raw);
  } catch {
    return { whisperThreadsMode: "auto", speakerDiarizationEnabled: false };
  }
}

export function writeAppSettings(userDataDir: string, settings: AppSettings): void {
  const filePath = settingsFilePath(userDataDir);
  const normalized = normalizeAppSettings({
    profileOverrideId: settings.profileOverrideId,
    whisperThreadsMode: settings.whisperThreadsMode,
    whisperThreads: settings.whisperThreads,
    speakerDiarizationEnabled: settings.speakerDiarizationEnabled,
  });
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");
}

import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_AUDIO_NORMALIZATION,
  DEFAULT_WHISPER_DECODE_MODE,
  MAX_WHISPER_PROMPT_CHARS,
  normalizeAudioNormalization,
  normalizeWhisperDecodeMode,
  type AudioNormalization,
  type WhisperDecodeMode,
} from "@hr-transcribe/core";

export type WhisperThreadsMode = "auto" | "manual";

export interface AppSettings {
  profileOverrideId?: string;
  whisperThreadsMode?: WhisperThreadsMode;
  whisperThreads?: number;
  /** whisper.cpp tinydiarize: přepis s označením Speaker 1…N */
  speakerDiarizationEnabled?: boolean;
  /** Silero VAD — ořeže ticho před přepisem. */
  vadEnabled?: boolean;
  /** Náročnost dekódování; `smart` volí podle délky nahrávky. */
  decodeMode?: WhisperDecodeMode;
  /** Vlastní jména a termíny předané whisperu přes `--prompt`. */
  whisperVocabulary?: string;
  /** Úprava hlasitosti při převodu na WAV. */
  audioNormalization?: AudioNormalization;
  /** Opakovat přepis s jinými parametry, když výsledek vypadá poškozeně. */
  retryOnWeakTranscript?: boolean;
  /** Plně lokální shrnutí přepisu přes llama.cpp. */
  localSummaryEnabled?: boolean;
}

const SETTINGS_FILE = "settings.json";

/** Vocabulary beyond the prompt budget is dead weight; cap it on write. */
const MAX_VOCABULARY_CHARS = MAX_WHISPER_PROMPT_CHARS;

export function settingsFilePath(userDataDir: string): string {
  return path.join(userDataDir, SETTINGS_FILE);
}

function defaultSettings(): AppSettings {
  return {
    whisperThreadsMode: "auto",
    speakerDiarizationEnabled: false,
    vadEnabled: true,
    decodeMode: DEFAULT_WHISPER_DECODE_MODE,
    whisperVocabulary: "",
    audioNormalization: DEFAULT_AUDIO_NORMALIZATION,
    retryOnWeakTranscript: true,
    localSummaryEnabled: false,
  };
}

export function normalizeAppSettings(raw: AppSettings): AppSettings {
  const normalized: AppSettings = {};
  if (raw.profileOverrideId?.trim()) {
    normalized.profileOverrideId = raw.profileOverrideId.trim();
  }
  const mode = raw.whisperThreadsMode === "manual" ? "manual" : "auto";
  normalized.whisperThreadsMode = mode;
  normalized.speakerDiarizationEnabled = raw.speakerDiarizationEnabled === true;
  normalized.vadEnabled = raw.vadEnabled !== false;
  normalized.decodeMode = normalizeWhisperDecodeMode(raw.decodeMode);
  normalized.whisperVocabulary = (raw.whisperVocabulary ?? "")
    .slice(0, MAX_VOCABULARY_CHARS)
    .trim();
  normalized.audioNormalization = normalizeAudioNormalization(raw.audioNormalization);
  normalized.retryOnWeakTranscript = raw.retryOnWeakTranscript !== false;
  normalized.localSummaryEnabled = raw.localSummaryEnabled === true;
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
    if (!fs.existsSync(filePath)) return defaultSettings();
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as AppSettings;
    if (raw.profileOverrideId === "") delete raw.profileOverrideId;
    return normalizeAppSettings(raw);
  } catch {
    return defaultSettings();
  }
}

export function writeAppSettings(userDataDir: string, settings: AppSettings): void {
  const filePath = settingsFilePath(userDataDir);
  const normalized = normalizeAppSettings({
    profileOverrideId: settings.profileOverrideId,
    whisperThreadsMode: settings.whisperThreadsMode,
    whisperThreads: settings.whisperThreads,
    speakerDiarizationEnabled: settings.speakerDiarizationEnabled,
    vadEnabled: settings.vadEnabled,
    decodeMode: settings.decodeMode,
    whisperVocabulary: settings.whisperVocabulary,
    audioNormalization: settings.audioNormalization,
    retryOnWeakTranscript: settings.retryOnWeakTranscript,
    localSummaryEnabled: settings.localSummaryEnabled,
  });
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");
}

/** Merge a partial settings update from the UI onto the stored values. */
export function mergeAppSettings(
  current: AppSettings,
  input: Partial<AppSettings>
): AppSettings {
  const pick = <K extends keyof AppSettings>(key: K): AppSettings[K] =>
    input[key] !== undefined ? input[key] : current[key];

  return {
    profileOverrideId: pick("profileOverrideId"),
    whisperThreadsMode: pick("whisperThreadsMode"),
    whisperThreads: pick("whisperThreads"),
    speakerDiarizationEnabled: pick("speakerDiarizationEnabled"),
    vadEnabled: pick("vadEnabled"),
    decodeMode: pick("decodeMode"),
    whisperVocabulary: pick("whisperVocabulary"),
    audioNormalization: pick("audioNormalization"),
    retryOnWeakTranscript: pick("retryOnWeakTranscript"),
    localSummaryEnabled: pick("localSummaryEnabled"),
  };
}

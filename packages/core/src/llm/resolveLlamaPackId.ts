import type { Acceleration, OsId } from "../types.js";

export const LOCAL_SUMMARY_MODEL_ID = "model-llm-summary-cs";

/**
 * llama.cpp runtime pack per OS and acceleration, ordered so an unavailable
 * accelerated pack degrades to the CPU one — same contract as the whisper packs.
 */
export function resolveLlamaPackChain(os: OsId, acceleration: Acceleration): string[] {
  if (os === "darwin") return ["llama-darwin-arm64-metal"];
  if (os === "linux") return ["llama-linux-x64-cpu"];
  if (acceleration === "cuda") return ["llama-win-x64-cuda12", "llama-win-x64-cpu"];
  return ["llama-win-x64-cpu"];
}

const BINARY_NAMES: Record<OsId, string[]> = {
  win32: ["llama-cli.exe"],
  darwin: ["llama-cli"],
  linux: ["llama-cli"],
};

export function llamaBinaryNames(os: OsId): string[] {
  return BINARY_NAMES[os];
}

/** Local summarization needs the model resident in RAM; below this it thrashes. */
export const MIN_RAM_GB_FOR_LOCAL_SUMMARY = 16;

export function isLocalSummarySupported(ramGb: number): boolean {
  return ramGb >= MIN_RAM_GB_FOR_LOCAL_SUMMARY;
}

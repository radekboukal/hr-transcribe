import type { OsId } from "../types.js";

/** Remap profile packId to OS-appropriate CPU pack when profile references darwin-only id. */
export function resolvePackIdForOs(packId: string, os: OsId): string {
  if (packId === "whisper-darwin-arm64-cpu") {
    if (os === "win32") return "whisper-win-x64-cpu";
    if (os === "linux") return "whisper-linux-x64-cpu";
  }
  if (packId === "whisper-darwin-arm64-metal" && os !== "darwin") {
    if (os === "win32") return "whisper-win-x64-cpu";
    if (os === "linux") return "whisper-linux-x64-cpu";
  }
  return packId;
}

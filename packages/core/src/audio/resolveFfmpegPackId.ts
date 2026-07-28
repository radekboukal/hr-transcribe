import type { OsId } from "../types.js";

/** Runtime pack id for ffmpeg CLI per OS (stored under runtime-packs/). */
export function resolveFfmpegPackIdForOs(os: OsId): string {
  if (os === "win32") return "ffmpeg-win-x64-cpu";
  if (os === "darwin") return "ffmpeg-darwin-arm64-cpu";
  return "ffmpeg-linux-x64-cpu";
}

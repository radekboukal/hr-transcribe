/** Which STT backend to use in the desktop app. */
export function selectSttBackendMode(input: {
  isPackaged: boolean;
  useWhisperEnv: boolean;
}): "whisper" | "mock" {
  if (input.isPackaged || input.useWhisperEnv) return "whisper";
  return "mock";
}

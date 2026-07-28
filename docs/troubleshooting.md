# Troubleshooting — HR Transcribe

> CS: [troubleshooting.cs.md](./troubleshooting.cs.md)

| Symptom | What to try |
|---------|-------------|
| Pack download fails | Check VPN / internal GitHub access; use **Import from file** |
| Transcription OOM / very slow | Switch to smaller model profile (e.g. 8 GB / cpu-only) |
| CUDA pack fails at runtime | Fall back to Vulkan or CPU pack |
| Unsupported audio extension | Use wav, mp3, m4a, aac, ogg, opus, flac, webm, caf, 3gp, amr, mp4, wma, aif/aiff — or convert manually |
| Empty / failed transcription | Set language cs/en; install **ffmpeg** pack in step 1; accept **Convert to WAV** when offered |
| No TXT next to my recording after convert | After success, `.txt` is beside the **original** file (e.g. `interview.txt` next to `interview.m4a`), not in AppData — use the result link or open the recording folder |
| Wrong language quality | Set language explicitly to `cs` or `en` (not auto) |

_Status: expanded for formats and conversion._
# Building ffmpeg runtime packs

ffmpeg is distributed as a **runtime pack** (same flow as whisper.cpp) under `runtime-packs/ffmpeg-*` in user data. Used to convert phone / recorder formats to 16 kHz mono WAV before whisper.

## Windows x64

1. Download a static build (e.g. [BtbN FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds/releases) `ffmpeg-master-latest-win64-gpl.zip`).
2. Create `ffmpeg-win-x64-cpu.zip` containing `ffmpeg.exe` at zip root (or under `bin/`).
3. SHA256 → `config/registry.json` entry `ffmpeg-win-x64-cpu`.
4. Upload to internal release `runtime-v1`.

## macOS Apple Silicon

1. Use a static arm64 build or `brew install ffmpeg` and copy `ffmpeg` into zip root or `bin/`.
2. Package as `ffmpeg-darwin-arm64-cpu.zip`.

## Linux x64

1. Static build or distro `ffmpeg` binary in `ffmpeg-linux-x64-cpu.tar.gz` with `bin/ffmpeg`.

## Size

Expect ~50–90 MB per platform — inform IT before publishing.

_Status: manual until CI._

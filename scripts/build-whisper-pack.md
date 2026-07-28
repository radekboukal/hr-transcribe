# Building whisper.cpp runtime packs

Runtime packs are **not** bundled in the Electron installer. DevOps builds platform-specific whisper.cpp CLIs and publishes ZIPs to internal GitHub Releases (`runtime-v1`).

## macOS Apple Silicon (Metal)

1. Clone [whisper.cpp](https://github.com/ggerganov/whisper.cpp) at a pinned tag.
2. Build with Metal: `cmake -B build -DWHISPER_METAL=1` then `cmake --build build -j`.
3. Zip `build/bin/whisper-cli` (or `main`) into `whisper-darwin-arm64-metal.zip` with layout:
   - `whisper-cli` or `main` at zip root or under `bin/`.
4. Compute SHA256 and update `config/registry.json`.
5. Upload to internal release `runtime-v1`.

## CPU fallbacks

Repeat for `whisper-darwin-arm64-cpu`, `whisper-win-x64-cpu`, `whisper-linux-x64-cpu` without GPU flags.

## Models

Publish `ggml-*.bin` under release `models-v1` with checksums in `registry.json`.

_Status: manual process until CI pipeline is added._

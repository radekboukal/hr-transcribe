# Building whisper.cpp runtime packs

Runtime packs are **not** bundled in the Electron installer. DevOps builds or mirrors
platform-specific whisper.cpp CLIs and publishes archives to internal GitHub Releases
(`runtime-v1`). Pack ids and expected asset names live in
[`config/registry.json`](../config/registry.json).

Every pack must contain `whisper-cli` (or `main`) at the archive root, under `bin/`, or under
`Release/` — see `findBinary` in `packages/stt/src/WhisperCppBackend.ts`.

## Mirror-only packs (no build needed)

These exist as official whisper.cpp v1.9.1 release assets; download, rename, upload, and put
the SHA256 in `registry.json`.

| Pack id | Upstream asset |
|---------|----------------|
| `whisper-win-x64-cpu` | `whisper-bin-x64.zip` |
| `whisper-win-x64-blas` | `whisper-blas-bin-x64.zip` |
| `whisper-win-x64-cuda12` | `whisper-cublas-12.4.0-bin-x64.zip` |
| `whisper-win-x64-cuda11` | `whisper-cublas-11.8.0-bin-x64.zip` |
| `whisper-linux-x64-cpu` | `whisper-bin-ubuntu-x64.tar.gz` |

## macOS Apple Silicon (Metal)

Upstream publishes only an xcframework, so this pack must be built.

```bash
git clone https://github.com/ggml-org/whisper.cpp && cd whisper.cpp
git checkout v1.9.1
cmake -B build -DGGML_METAL=ON -DGGML_METAL_EMBED_LIBRARY=ON -DCMAKE_BUILD_TYPE=Release
cmake --build build -j --config Release
```

`GGML_METAL_EMBED_LIBRARY=ON` compiles the Metal shaders into the binary — without it the pack
also needs `ggml-metal.metal` alongside the executable.

Zip `build/bin/whisper-cli` plus the `libggml*.dylib` / `libwhisper*.dylib` files from
`build/bin` into `whisper-darwin-arm64-metal.zip`.

## Vulkan (Windows / Linux)

No upstream Vulkan release exists. Requires the Vulkan SDK.

```bash
cmake -B build -DGGML_VULKAN=ON -DCMAKE_BUILD_TYPE=Release
cmake --build build -j --config Release
```

Package as `whisper-win-x64-vulkan.zip` / `whisper-linux-x64-vulkan.tar.gz`. One Vulkan pack
covers both AMD and Intel iGPUs.

## CUDA on Linux

```bash
cmake -B build -DGGML_CUDA=ON -DCMAKE_BUILD_TYPE=Release
cmake --build build -j --config Release
```

Package as `whisper-linux-x64-cuda12.tar.gz` together with the CUDA runtime libraries.

## CPU fallbacks

Same commands without any GPU flag, for `whisper-darwin-arm64-cpu`.

## llama.cpp packs (local summarization)

Pinned to [`llama.cpp`](https://github.com/ggml-org/llama.cpp) build `b10299`. Each pack must
contain `llama-cli` / `llama-cli.exe`.

| Pack id | How to produce |
|---------|----------------|
| `llama-win-x64-cpu` | Mirror `llama-b10299-bin-win-cpu-x64.zip` unchanged |
| `llama-win-x64-cuda12` | Extract `llama-b10299-bin-win-cpu-x64.zip` **and** `llama-b10299-bin-win-cuda-12.4-x64.zip` into one folder, then re-zip — llama.cpp ships the CUDA backend separately from the CLI |
| `llama-darwin-arm64-metal` | Mirror `llama-b10299-bin-macos-arm64.tar.gz` (Metal is on by default) |
| `llama-linux-x64-cpu` | Mirror `llama-b10299-bin-ubuntu-x64.tar.gz` |

## Models

Publish `ggml-*.bin` under release `models-v1` with checksums in `registry.json`.

The Silero VAD model (`model-vad-silero-v5`) and the whisper models are mirrored from Hugging
Face; their SHA256 values are already filled in. `model-llm-summary-cs` (4.7 GB GGUF) needs its
checksum added after mirroring.

_Status: manual process until CI pipeline is added._

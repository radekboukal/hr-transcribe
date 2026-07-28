# Artifact registry — HR Transcribe

> CS: [artifact-registry.cs.md](./artifact-registry.cs.md)

## Source

Internal GitHub Releases (`config/registry.json` → `baseUrl`, `publicFallbackEnabled: false`).

## Pack naming

`whisper-<os>-<arch>-<accel>.zip`  
Examples: `whisper-darwin-arm64-metal`, `whisper-win-x64-cuda`, `whisper-linux-x64-vulkan`, `whisper-*-cpu`.

## Models

`model-<name>` assets (e.g. `ggml-medium.bin`) with sha256 in registry.

## Offline

Import ZIP must match registry sha256.

_Status: skeleton — replace example.internal URL with real org._

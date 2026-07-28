# Registry artefaktů — HR Transcribe

> EN: [artifact-registry.md](./artifact-registry.md)

## Zdroj

Interní GitHub Releases (`config/registry.json` → `baseUrl`). Pokud mirror není nastavený nebo asset na něm chybí, aplikace automaticky stáhne z `upstream.url` v registry (whisper.cpp / Hugging Face / BtbN FFmpeg-Builds / Evermeet na macOS).

**Zrcadlení z upstream:** [artifact-mirror.cs.md](./artifact-mirror.cs.md)

## Pojmenování packů

`whisper-<os>-<arch>-<accel>.zip`  
Příklady: `whisper-darwin-arm64-metal`, `whisper-win-x64-cuda`, `whisper-linux-x64-vulkan`, `whisper-*-cpu`.

## Modely

Assety `model-<name>` (např. `ggml-medium.bin`) se sha256 v registry.

## Offline

Import ZIP musí sedět na sha256 z registry.

_Status: skeleton — nahradit example.internal URL skutečnou org._

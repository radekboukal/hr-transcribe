# Acceleration matrix

> CS: [acceleration-matrix.cs.md](./acceleration-matrix.cs.md)

Every profile declares a **pack chain**: the accelerated pack first, then fallbacks, always
ending with the OS CPU pack. The app installs the first entry and runs the first one that is
actually installed, so a missing GPU pack degrades instead of failing (`resolvePackChainForOs`
+ `selectInstalledPackId`).

| Platform | Acceleration | Pack chain | Model (reference) | Upstream availability |
|----------|--------------|------------|-------------------|-----------------------|
| win32 x64 + NVIDIA | CUDA | `whisper-win-x64-cuda12` → `cuda11` → `blas` → `cpu` | model-medium / large-v3-q5 | **Published** — `whisper-cublas-12.4.0-bin-x64.zip` (647 MB), `whisper-cublas-11.8.0-bin-x64.zip` (266 MB) |
| win32 x64 + AMD/Intel | Vulkan | `whisper-win-x64-vulkan` → `blas` → `cpu` | model-small | **Must be built** — no upstream Vulkan release |
| win32 x64 | CPU | `whisper-win-x64-blas` → `cpu` | model-medium / small | **Published** — `whisper-blas-bin-x64.zip` (20 MB) |
| darwin arm64 | Metal | `whisper-darwin-arm64-metal` → `whisper-darwin-arm64-cpu` | model-medium / large-v3-q5 | **Must be built** — upstream ships only an xcframework |
| linux x64 + NVIDIA | CUDA | `whisper-linux-x64-cuda12` → `whisper-linux-x64-cpu` | model-medium | **Must be built** |
| linux x64 | CPU | `whisper-linux-x64-cpu` | model-medium / small | **Published** — `whisper-bin-ubuntu-x64.tar.gz` |

Packs marked *Must be built* have `sha256: REPLACE_AFTER_BUILD` in
[`config/registry.json`](../config/registry.json); build them per
[`scripts/build-whisper-pack.md`](../scripts/build-whisper-pack.md) and upload to the internal
mirror. Until then those profiles run on the next chain entry and the Configuration window shows
the substitution under *Přepisovací nástroj*.

Flash attention is on by default in whisper.cpp v1.9.1 (`flash_attn = true`), so no profile
passes `-fa` explicitly.

## Supporting artifacts

| Artifact | Id | Size | Purpose |
|----------|----|------|---------|
| Silero VAD | `model-vad-silero-v5` | 0.9 MB | Trims silence before decoding (`--vad`) |
| tinydiarize | `model-small-en-tdrz` | ~500 MB | Speaker labels; **English-only model** |
| llama.cpp | `llama-*` | 50–400 MB | Local summarization runtime |
| Summary model | `model-llm-summary-cs` | 4.7 GB | Qwen2.5-7B-Instruct Q4_K_M |

Throughput on M3 16 GB / medium: _pending first Metal pack build._

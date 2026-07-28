# Acceleration matrix

> CS: [acceleration-matrix.cs.md](./acceleration-matrix.cs.md)

| Platform | Acceleration | Pack ID | Model (reference) | Notes |
|----------|--------------|---------|-------------------|-------|
| darwin arm64 | Metal | whisper-darwin-arm64-metal | model-medium | Reference M3 16 GB — measure after first pack |
| darwin arm64 | CPU | whisper-darwin-arm64-cpu | model-small | Fallback |
| win32 x64 | CPU | whisper-win-x64-cpu | model-small | CUDA/Vulkan packs TBD |
| linux x64 | CPU | whisper-linux-x64-cpu | model-small | |

Throughput on M3 16 GB / medium: _pending first Metal pack build (Task 9)._

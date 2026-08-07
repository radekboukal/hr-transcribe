# Architecture — Přepisovač

> CS: [architecture.cs.md](./architecture.cs.md)

## Purpose

Offline transcription of recordings to text. Audio stays on the device; the **transcript** is summarized locally (llama.cpp) or by pasting the text into any AI chat.

## Context

```
[Audio file] → [Electron app] → [Extension validation + optional probe]
     → [HW detect + JSON profile]
     → [Runtime pack + model + ffmpeg from GitHub Releases]
     → [whisper.cpp] → [TXT next to input audio]
     → (on failure) [ffmpeg → WAV in cache] → [whisper] → [TXT next to original recording]
     → [Local summary, or paste into an AI chat with the prompt pack]
```

## Containers

- **Desktop app** (`apps/desktop`): UI, clipboard, file dialogs.
- **Core** (`packages/core`): hardware detection, profile matching, job orchestration.
- **STT** (`packages/stt`): pluggable `SttBackend`; default `WhisperCppBackend`.
- **Artifacts** (`packages/artifacts`): download/import/verify packs and models.

## Security boundary

- STT: local only.
- Network: only the artifact registry (GitHub Releases) or offline import.
- External AI chat: transcript text only, never audio.

## Extensibility

New acceleration or engine = new runtime pack + registry entry + optional `SttBackend` implementation. UX unchanged.

_Status: audio pipeline including transcode documented._

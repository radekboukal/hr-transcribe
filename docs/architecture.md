# Architecture — HR Transcribe

> CS: [architecture.cs.md](./architecture.cs.md)

## Purpose

Offline interview transcription for HR. Audio stays on the device; optional summarization of the **transcript** happens in uuAiChat.

## Context

```
[Audio file] → [Electron app] → [Extension validation + optional probe]
     → [HW detect + JSON profile]
     → [Runtime pack + model + ffmpeg from internal GitHub]
     → [whisper.cpp] → [TXT next to input audio]
     → (on failure) [ffmpeg → WAV in cache] → [whisper] → [TXT next to original recording]
     → [User pastes into uuAiChat with prompt pack]
```

## Containers

- **Desktop app** (`apps/desktop`): UI, clipboard, file dialogs.
- **Core** (`packages/core`): hardware detection, profile matching, job orchestration.
- **STT** (`packages/stt`): pluggable `SttBackend`; default `WhisperCppBackend`.
- **Artifacts** (`packages/artifacts`): download/import/verify packs and models.

## Security boundary

- STT: local only.
- Network: only approved artifact registry (internal GitHub) or offline import.
- uuAiChat: transcript text only (approved).

## Extensibility

New acceleration or engine = new runtime pack + registry entry + optional `SttBackend` implementation. UX unchanged.

_Status: audio pipeline including transcode documented._

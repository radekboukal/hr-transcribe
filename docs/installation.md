# Installation — HR Transcribe

> CS: [installation.cs.md](./installation.cs.md)

## Overview

1. **App installer** — slim Electron package (NSIS/portable on Windows, DMG on macOS, AppImage on Linux). Does not bundle whisper.cpp or models.
2. **First run in the app** — *Transcription readiness*: download or import the runtime pack and model for the detected hardware profile.

## Steps for HR users

1. Install the app from IT distribution (artifact from `npm run dist`, internal release, or [GitHub Releases](https://github.com/radekboukal/hr-transcribe/releases) for tagged builds).
2. Open the app — confirm the detected hardware profile.
3. In the readiness section, download pack + model, or use **Import** (ZIP from IT).
4. Drag audio, choose language, click **Transcribe**.

## Requirements

- No Python, CUDA toolkit, Homebrew, or Buzz required.
- Access to internal GitHub for artifact download, or offline ZIP matching the registry.
- GPU drivers from the OS vendor when using GPU packs.

## Developers

```bash
cd hr-transcribe
node scripts/setup.mjs
npm test
npm run dev
```

The packaged app uses whisper.cpp automatically; `npm run dev` without packs uses mock STT, or set `HR_TRANSCRIBE_USE_WHISPER=1`.

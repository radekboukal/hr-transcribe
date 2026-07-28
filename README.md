# HR Transcribe

Offline interview transcription for HR (Mac / Windows / Linux).

- **Design spec:** [`docs/superpowers/specs/2026-07-27-hr-audio-transcribe-design.md`](../docs/superpowers/specs/2026-07-27-hr-audio-transcribe-design.md)
- **Implementation plan:** [`docs/superpowers/plans/2026-07-27-hr-audio-transcribe.md`](../docs/superpowers/plans/2026-07-27-hr-audio-transcribe.md)
- **User docs:** [`docs/`](./docs/) (CS + EN)

Phase 1: local whisper.cpp transcription → copy transcript + prompt into uuAiChat.

Audio never uses public cloud STT. Artifact packs come from **internal GitHub Releases**.

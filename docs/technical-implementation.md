# Technical implementation — HR Transcribe

> CS: [technical-implementation.cs.md](./technical-implementation.cs.md)

## Repo layout

See design spec and `README.md`. Monorepo-style folders under `hr-transcribe/`.

## STT adapter

`SttBackend.ensureReady` / `transcribe` — default `WhisperCppBackend` spawns CLI from a side-loaded runtime pack.

Optional `AbortSignal` on `TranscribeOptions` stops the running whisper child (`child.kill()`). Desktop exposes IPC `job:cancel`; cancellations use `TranscribeCancelledError` from `@hr-transcribe/core`.

## Profiles

JSON files in `config/profiles/`, schema in `config/profiles.schema.json`.

| Profile id | Acceleration | Model (default) |
|------------|--------------|-----------------|
| apple-silicon-16gb | metal | model-medium |
| _(more to add)_ | | |

Profiles may set `whisper.threads` (JSON expert override). When `null` and the user has no manual override, the automatic heuristic applies.

## CPU threads (whisper `-t`)

- `detectHardware()` adds `cpuLogicalCores` (`os.availableParallelism`) and `gpuCount` (Apple Silicon / `nvidia-smi`).
- `recommendWhisperThreads(hw, acceleration)`:
  - `usable = max(1, cpuLogicalCores - 1)` (headroom for OS/Electron)
  - CPU profile: `min(usable, 16)`
  - GPU profile (metal/cuda/vulkan): `min(usable, 8)`
- `resolveWhisperThreads({ hw, profile, userThreadsOverride })` priority:
  1. positive `userThreadsOverride` from `settings.json` (manual mode)
  2. positive `profile.whisper.threads`
  3. recommended value above
- `runTranscribeJob` always passes resolved `threads` to `WhisperCppBackend` (CLI `-t`).
- Desktop: `hw:get` returns recommended and effective threads; `settings:set` stores `whisperThreadsMode` / `whisperThreads`.

## Speaker recognition (tinydiarize)

- Setting `speakerDiarizationEnabled` in `settings.json` (UI: Settings → Speaker recognition).
- When enabled, `runTranscribeJob` / `resolveTranscribeArtifacts` switch the model to `model-small-en-tdrz` and add CLI `-tdrz` (plus `-oj` for JSON segments).
- `WhisperCppBackend` remaps `[SPEAKER_TURN]` / `speaker_turn_next` to `Speaker N: …` lines.
- Upstream model: Hugging Face `akashmjn/tinydiarize-whisper.cpp` (`small.en-tdrz` only).

## Build / run

Document Node version, `npm`/`pnpm` scripts, and Electron packaging here during implementation.

_Status: skeleton._

# Technická implementace — HR Transcribe

> EN: [technical-implementation.md](./technical-implementation.md)

## Struktura repa

Viz design spec a `README.md`. Složky pod `hr-transcribe/`.

## STT adapter

`SttBackend.ensureReady` / `transcribe` — default `WhisperCppBackend` spouští CLI z side-loadovaného runtime packu.

Volitelný `AbortSignal` v `TranscribeOptions` ukončí běžící whisper proces (`child.kill()`). Desktop: IPC `job:cancel`, `TranscribeCancelledError` v `@hr-transcribe/core`.

## Profily

JSON v `config/profiles/`, schema v `config/profiles.schema.json`.

| Profile id | Akcelerace | Model (default) |
|------------|------------|-----------------|
| apple-silicon-16gb | metal | model-medium |
| _(další doplnit)_ | | |

Profily mohou obsahovat `whisper.threads` (expert override v JSON). Pokud je `null` a uživatel nemá vlastní režim, použije se automatická heuristika.

## CPU vlákna (whisper `-t`)

- `detectHardware()` doplňuje `cpuLogicalCores` (`os.availableParallelism`) a `gpuCount` (Apple Silicon / `nvidia-smi`).
- `recommendWhisperThreads(hw, acceleration)`:
  - `usable = max(1, cpuLogicalCores - 1)` (rezerva pro OS/Electron)
  - CPU profil: `min(usable, 16)`
  - GPU profil (metal/cuda/vulkan): `min(usable, 8)`
- `resolveWhisperThreads({ hw, profile, userThreadsOverride })` — priorita:
  1. kladné `userThreadsOverride` z `settings.json` (režim manual)
  2. kladné `profile.whisper.threads`
  3. doporučená hodnota výše
- `runTranscribeJob` vždy předá vyřešené `threads` do `WhisperCppBackend` (CLI `-t`).
- Desktop: `hw:get` vrací doporučené a efektivní vlákna; `settings:set` ukládá `whisperThreadsMode` / `whisperThreads`.

## Rozpoznávání mluvčích (tinydiarize)

- Nastavení `speakerDiarizationEnabled` v `settings.json` (UI: Nastavení → Rozpoznávání mluvčích).
- Při zapnutí `runTranscribeJob` / `resolveTranscribeArtifacts` přepnou model na `model-small-en-tdrz` a přidají CLI `-tdrz` (+ `-oj` pro JSON segmenty).
- `WhisperCppBackend` po běhu přemapuje `[SPEAKER_TURN]` / `speaker_turn_next` na řádky `Speaker N: …`.
- Upstream model: Hugging Face `akashmjn/tinydiarize-whisper.cpp` (jen `small.en-tdrz`).

## Build / běh

Zde při implementaci doplnit verzi Node, skripty a Electron packaging.

_Status: skeleton._

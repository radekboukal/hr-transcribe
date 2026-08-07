# User guide — Přepisovač

> CS: [user-guide.cs.md](./user-guide.cs.md)

## What this app does

Transcribes a recording to text **on your computer**. Summarize it in the app, or copy the text with a prepared prompt into any AI chat.

## Basic flow

1. Open the app — check **Transcription readiness** (runtime pack + model for your hardware profile).
2. If pack or model is missing, use **Download** (GitHub Releases) or **Import** (ZIP file).
3. Drag an audio file into the drop zone, or click **Choose file**. Supported extensions: wav, mp3, m4a, aac, ogg, opus, flac, webm, caf, 3gp, amr, aif, aiff, mp4, wma.
4. Choose language: **Czech** (default) or **English**.
5. Confirm the suggested hardware profile (or pick another) — pack/model and **ffmpeg** (for optional conversion) status updates for that profile.
6. Click **Transcribe** and wait. While transcribing, use **Stop transcription** to cancel (resume from where you left off is not supported yet).
7. **Copy** the transcript (or “prompt + transcript”) and paste into an AI chat. The link under the result opens the `.txt` file on disk.

## Settings (menu)

In **Hardware & profiles** settings you can:

- Review detected hardware (CPU cores, GPU, RAM) and optionally **override the transcription hardware profile**.
- Set **CPU threads for whisper.cpp** (`-t`):
  - **Automatic** — the app recommends a count from core count and profile acceleration (CPU vs Metal/CUDA/Vulkan), leaving one core for the OS and the app.
  - **Custom** — manual value (clamped to your machine).
- Whisper still uses CPU threads with GPU acceleration; most compute runs on the GPU.

In **Speaker recognition** (Settings → Speaker recognition…) you can enable tinydiarize (`-tdrz`): labels transcript turns as `Speaker 1`, `Speaker 2`, …. Speaker count is inferred from the recording. Requires model `model-small-en-tdrz` (experimental; works best for English — Czech ASR quality may drop).

Settings are stored in `settings.json` under the app user data folder.

## Where the transcript file is saved

- Normal run: in the **same folder** as the audio file, named `{basename without extension}.txt` (e.g. `meeting.m4a` → `meeting.txt`).
- After **Convert to WAV** and a successful retry, the `.txt` is still next to the **original** recording (not in the app data folder). The temporary WAV stays in the app cache only.

## Convert to WAV

- Offered when transcription fails because of codec/format (not when the file extension is completely unsupported).
- Requires the **ffmpeg** pack from step 1 (**Download required files**).

## Tips

- Prefer a quiet room and a clear microphone.
- Do not upload the audio file to public AI / cloud transcription services.
- The packaged app uses whisper.cpp; dev builds without packs may use a mock transcript (see developer setup).

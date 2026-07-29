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

## macOS without an Apple Developer account

Official signing and notarization require a paid Apple Developer Program membership — **without it**, you cannot get “normal” Gatekeeper behavior after a browser download. The **“app is damaged”** message for a GitHub DMG is expected for unsigned builds (quarantine + Gatekeeper), not a corrupt file. **Open Anyway** in System Settings often does not appear for this case.

Recommended options:

| Option | Audience | Steps |
|--------|----------|--------|
| **A — local build** | Mac with Node 20+ (dev / IT) | Clone repo, `node scripts/setup.mjs`, `npm run dist:mac -w @hr-transcribe/desktop`, run the `.app` under `apps/desktop/release/…` (no DMG download). |
| **B — release DMG + script** | HR user after DMG install | After copying to Applications, run `mac-unsigned-install.sh` from the release (or `scripts/` in the repo). |
| **C — Windows** | When Mac is optional | Use the `.exe` from the same release. |

**B — after DMG install:**

```bash
chmod +x ~/Downloads/mac-unsigned-install.sh
~/Downloads/mac-unsigned-install.sh
```

Or manually:

```bash
xattr -cr "/Applications/HR Přepisovač.app"
```

Then **right-click → Open** on first launch.

MDM or internal file copy (not a browser download) may avoid quarantine — check with IT.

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

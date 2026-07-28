# Developer setup — HR Transcribe

> CS: [developer-setup.cs.md](./developer-setup.cs.md)

## Prerequisites

- Node.js **20+** (LTS)
- Access to internal GitHub for runtime packs (or offline ZIP import)
- For real whisper.cpp runs: set `HR_TRANSCRIBE_USE_WHISPER=1` when starting the desktop app
- If `Electron failed to install correctly` appears after `npm install`, run: `node node_modules/electron/install.js` (also runs via root `postinstall` unless `ignore-scripts=true` in `.npmrc`)

### npm and lockfile

`package-lock.json` targets **registry.npmjs.org** (GitHub Actions CI). Local install:

```bash
npm ci
# if a corporate npm mirror breaks resolution:
npm install --userconfig .npmrc.public
node node_modules/electron/install.js
```

[.npmrc.public](../.npmrc.public) forces the public registry and keeps `ignore-scripts=true`.

## Run from source

```bash
cd hr-transcribe
node scripts/setup.mjs
npm test
npm run build
npm run dev
```

By default `npm run dev` uses a **mock** STT backend (no packs required). Set `HR_TRANSCRIBE_USE_WHISPER=1` to use whisper.cpp after importing packs. The **packaged** app always uses whisper.cpp.

_Status: MVP implemented._

## Packaging — which tool when

| Situation | Command | Output |
|-----------|---------|--------|
| Quick Windows build on your PC | `npm run distro:win` or `distro:host` (Windows) | NSIS + portable `.exe` in `apps/desktop/release/` |
| Mac-only on a Mac | `npm run distro:mac` / `distro:host` (macOS) | DMG `arm64` + `x64` |
| Win + Mac from Windows, Mac on LAN | `npm run distro` + `HR_TRANSCRIBE_MAC_BUILD_SSH` | Win local, Mac over SSH ([scripts/distro.mjs](../scripts/distro.mjs)) |
| **Win + Mac without a Mac** | GitHub Actions (below) | Download artifacts from Actions |
| UI development | `npm run dev` | no installer |

electron-builder **cannot** build macOS packages on Windows (`--mac` on Windows fails).

### Local: Windows + Mac over SSH

```powershell
$env:HR_TRANSCRIBE_MAC_BUILD_SSH = "user@your-mac.local"
$env:HR_TRANSCRIBE_MAC_REPO_PATH = "~/projects/hr-transcribe"   # optional
$env:HR_TRANSCRIBE_MAC_FETCH = "1"   # optional: copy DMG/ZIP into release/
npm run distro
```

The Mac needs the same clone and `npm ci`.

### GitHub Actions (recommended for Win + DMG)

Repository: [github.com/radekboukal/hr-transcribe](https://github.com/radekboukal/hr-transcribe)

Workflow: [.github/workflows/desktop-release.yml](../.github/workflows/desktop-release.yml)

1. Push a branch with the workflow and current `package-lock.json`.
2. On GitHub: **Settings → Actions → General** — enable Actions.
3. **Actions** → *HR Transcribe desktop release* → **Run workflow**.
4. When finished, download artifacts:
   - `desktop-windows-latest` — Setup + portable `.exe`
   - `desktop-macos-latest` — DMG for Apple Silicon and Intel

CI runs `npm ci` against npmjs.org, then `node node_modules/electron/install.js` (because `ignore-scripts=true` in `.npmrc`), `npm test`, then `dist:win` / `dist:mac`.

Whisper runtime packs are **not** bundled in the installer — users download them in the app (see [installation.md](./installation.md)).

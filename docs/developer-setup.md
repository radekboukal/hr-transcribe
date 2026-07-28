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
| **Win + Mac without a Mac** | GitHub Actions (below) | Artifacts or [GitHub Releases](https://github.com/radekboukal/hr-transcribe/releases) |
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

### GitHub Actions

Repository: [github.com/radekboukal/hr-transcribe](https://github.com/radekboukal/hr-transcribe)

| Workflow | File | Purpose |
|----------|------|---------|
| **CI** | [.github/workflows/ci.yml](../.github/workflows/ci.yml) | `npm test` on every PR and push to `main` (no installers) |
| **Desktop release** | [.github/workflows/desktop-release.yml](../.github/workflows/desktop-release.yml) | Windows + macOS packages |

Both workflows run `npm ci` against npmjs.org, then `node node_modules/electron/install.js` (because `ignore-scripts=true` in `.npmrc`).

#### Official release (GitHub Releases)

1. Align [`apps/desktop/package.json`](../apps/desktop/package.json) `version` with the tag you will push.
2. Update [changelog.md](./changelog.md), commit on `main`.
3. Create and push an annotated tag: `git tag v1.2.3` → `git push origin v1.2.3`.
4. The **desktop release** workflow builds on `windows-latest` and `macos-latest`, then publishes one **GitHub Release** with Win + Mac assets.

Published files: NSIS + portable `.exe`, `.dmg` / `.zip` for `arm64` and `x64`, and `.blockmap` where generated.

#### Manual build (artifacts only)

1. **Actions** → *HR Transcribe desktop release* → **Run workflow** (any branch).
2. Leave **publish** unchecked (default) — download artifacts when finished:
   - `desktop-win` — Setup + portable `.exe`
   - `desktop-mac` — DMG for Apple Silicon and Intel

To publish a release from the UI, check out a **`v*` tag** as the workflow ref, enable **publish**, optionally **draft**.

#### Phase 2 — code signing (optional secrets)

| Secret | Platform |
|--------|----------|
| `CSC_LINK`, `CSC_KEY_PASSWORD` | Windows Authenticode |
| `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` | macOS notarization (with electron-builder config) |

If secrets are unset, builds remain unsigned (expected for internal distribution).

Whisper runtime packs are **not** bundled in the installer — users download them in the app (see [installation.md](./installation.md)).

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

The desktop release job runs `npm run verify:package` in `apps/desktop` after `electron-builder` to ensure packaged renderer CSS is present and inlined into HTML (guards against broken modal layout).

Do **not** enable `asarUnpack` for renderer (or other) paths while packaging npm workspaces: `@hr-transcribe/*` resolve to `packages/*` outside `apps/desktop`, and electron-builder’s ASAR unpack filter throws (`… must be under apps/desktop`). Rely on inlined CSS instead ([`electron-builder.config.cjs`](../apps/desktop/electron-builder.config.cjs)).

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
Note: a tag pins a commit — after packaging fixes land on `master`, either dispatch on **`master`** (artifacts only) or move/create a new `v*` tag that points at the fixed commit. Re-running an old tag run rebuilds the old SHA.

#### Phase 2 — code signing (optional, only with a company Apple Developer account)

If you **do not have** (and will not get) Apple Developer Program membership, skip this section — see [macOS without an Apple Developer account](./installation.md#macos-without-an-apple-developer-account) (local `dist:mac` or `mac-unsigned-install.sh` on releases).

Without signing and notarization, macOS often reports the app as **“damaged”** after a browser download (Gatekeeper + quarantine). **Open Anyway** often does not appear; notarization is the only way to avoid manual user steps.

| Secret | Platform |
|--------|----------|
| `CSC_LINK`, `CSC_KEY_PASSWORD` | Windows Authenticode (`.pfx`) |
| `CSC_LINK_MAC`, `CSC_KEY_PASSWORD_MAC` | macOS **Developer ID Application** (`.p12` as Base64) — preferred over sharing `CSC_LINK` with the Windows cert |
| `APPLE_ID` | Apple ID enrolled in Apple Developer Program |
| `APPLE_APP_SPECIFIC_PASSWORD` | [App-specific password](https://account.apple.com/account/manage) (not your Apple ID password) |
| `APPLE_TEAM_ID` | Team ID from [developer.apple.com/account](https://developer.apple.com/account) |

**macOS one-time setup:**

1. Create a **Developer ID Application** certificate in Apple Developer and export as `.p12` (with password).
2. On a Mac: `base64 -i DeveloperID.p12 | pbcopy` — paste into `CSC_LINK_MAC`; put the password in `CSC_KEY_PASSWORD_MAC`.
3. Create an app-specific password for `APPLE_ID` → `APPLE_APP_SPECIFIC_PASSWORD`.
4. `APPLE_TEAM_ID` — 10 characters (e.g. `AB12CD34EF`).
5. Re-run the **desktop release** workflow; the macOS job log should show notarization (`apps/desktop/build/entitlements.mac*.plist`, `hardenedRuntime`).

After downloading the DMG:

```bash
spctl -a -vv -t install "/path/to/HR Přepisovač.app"
codesign -dv --verbose=4 "/path/to/HR Přepisovač.app"
```

Expect `source=Notarized Developer ID` and a successful `spctl`.

**Temporary workaround without a certificate (testing only):** after mounting the DMG, run `xattr -cr "/Applications/HR Přepisovač.app"` then first launch via right-click → Open. Not for end users.

If secrets are unset, builds remain unsigned (internal testing).

Whisper runtime packs are **not** bundled in the installer — users download them in the app (see [installation.md](./installation.md)).

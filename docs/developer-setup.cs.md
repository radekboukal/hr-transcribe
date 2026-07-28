# Vývojářské prostředí — HR Transcribe

> EN: [developer-setup.md](./developer-setup.md)

## Prerekvizity

- Node.js **20+** (LTS)
- Přístup na interní GitHub pro runtime packy (nebo offline import ZIP)
- Pro skutečný whisper.cpp: při startu desktop app nastavit `HR_TRANSCRIBE_USE_WHISPER=1`
- Chyba `Electron failed to install correctly`: spusťte `node node_modules/electron/install.js` (po `npm install` běží automaticky přes root `postinstall`, pokud nemáte `ignore-scripts=true` v `.npmrc`)

### npm a lockfile

`package-lock.json` je generovaný pro **registry.npmjs.org** (GitHub Actions CI). Lokální instalace:

```bash
npm ci
# nebo při problémech s firemním npm mirror:
npm install --userconfig .npmrc.public
node node_modules/electron/install.js
```

Soubor [.npmrc.public](../.npmrc.public) vynutí veřejný registry a respektuje `ignore-scripts=true` z projektu.

## Běh ze source

```bash
cd hr-transcribe
node scripts/setup.mjs
npm test
npm run build
npm run dev
```

Výchozí `npm run dev` používá **mock** STT backend (bez packů). Pro whisper.cpp po importu packů nastavte `HR_TRANSCRIBE_USE_WHISPER=1`. Zabalená aplikace (`npm run dist`) whisper používá vždy.

## Balíčkování — který nástroj kdy

| Situace | Příkaz | Výstup |
|--------|--------|--------|
| Rychlý Windows build na PC | `npm run distro:win` nebo `distro:host` (Windows) | NSIS + portable `.exe` v `apps/desktop/release/` |
| Jen Mac u vývojáře | `npm run distro:mac` / `distro:host` (macOS) | DMG `arm64` + `x64` |
| Win + Mac z Windows, Mac v síti | `npm run distro` + env `HR_TRANSCRIBE_MAC_BUILD_SSH` | Win lokálně, Mac přes SSH ([scripts/distro.mjs](../scripts/distro.mjs)) |
| **Win + Mac bez Macu** | GitHub Actions (viz níže) | Artefakty ke stažení z Actions |
| Vývoj UI | `npm run dev` | žádný instalátor |

electron-builder **neumí** macOS balíčky na Windows hostu (`--mac` na Windows selže).

### Lokálně: Windows + Mac přes SSH

```powershell
$env:HR_TRANSCRIBE_MAC_BUILD_SSH = "user@vase-mac.local"
$env:HR_TRANSCRIBE_MAC_REPO_PATH = "~/projekty/hr-transcribe"   # volitelné
$env:HR_TRANSCRIBE_MAC_FETCH = "1"   # volitelně stáhne DMG/ZIP do release/
npm run distro
```

Na Macu musí být stejný klon a `npm ci`.

### GitHub Actions (doporučeno pro Win + DMG)

Repo: [github.com/radekboukal/hr-transcribe](https://github.com/radekboukal/hr-transcribe)

Workflow: [.github/workflows/desktop-release.yml](../.github/workflows/desktop-release.yml)

1. Pushněte větev s workflow a aktuálním `package-lock.json`.
2. Na GitHubu: **Settings → Actions → General** — povolte Actions.
3. **Actions** → *HR Transcribe desktop release* → **Run workflow**.
4. Po doběhu stáhněte artefakty:
   - `desktop-windows-latest` — Setup + portable `.exe`
   - `desktop-macos-latest` — DMG pro Apple Silicon a Intel

CI spouští `npm ci` z npmjs.org, explicitně `node node_modules/electron/install.js` (kvůli `ignore-scripts=true` v `.npmrc`), `npm test`, pak `dist:win` / `dist:mac`.

Whisper runtime packy se do instalátoru **nedávají** — uživatel je stáhne v aplikaci (viz [installation.cs.md](./installation.cs.md)).

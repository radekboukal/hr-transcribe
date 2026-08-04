# Changelog — HR Transcribe

## Unreleased

- macOS desktop release: ad-hoc `codesign` po zabalení (`afterPack` v `electron-builder.config.cjs`) — platný podpis místo neplatného po přebalení Electronu; Gatekeeper pak nabídne *Přesto otevřít* místo „aplikace je poškozena“.
- Desktop release workflow: CI krok `Verify macOS signature` (`codesign --verify --strict`); release text s postupem přes Nastavení → Soukromí a zabezpečení.
- macOS bez Apple Developer: `mac-unsigned-install.sh` doplňuje `xattr -cr` o ad-hoc podpis a ověření; CS dokumentace (`installation.cs.md`, `troubleshooting.cs.md`) rozlišuje hlášky „poškozena“ vs „Apple nemůže zkontrolovat“.
- Desktop packaging: odstraněno `asarUnpack` (kolize s npm workspace junctiony `@hr-transcribe/*` → `packages/*`; electron-builder `getRelativePath` crash na Win/Mac). Renderer CSS zůstává inline; z ASAR se vynechávají `.d.ts` / source mapy.
- Desktop release workflow: oprava cesty k `mac-unsigned-install.sh` (`../../scripts` z `apps/desktop`) a upload skriptu do artefaktů.
- macOS bez Apple Developer: dokumentace instalace (lokální build / `scripts/mac-unsigned-install.sh` v release); volitelný podpis v CI jen pro firmu s Apple účtem.
- Desktop build: CSS rendereru se při `copy-renderer` vkládá do HTML (spolehlivé v zabalené aplikaci); CI po balení kontroluje `app.asar` (`verify:package`).
- Build/CI: odstraněny commitnuté `*.tsbuildinfo` a náhodné výstupy `tsc` ve `src/` — na čistém CI checkoutu `tsc` znovu emituje `dist/` (`.js` + `.d.ts`), takže desktop Package (Win/Mac) najde typy workspace balíčků.
- CI: GitHub Actions workflow `ci.yml` (testy na PR a push na `main`).
- Release: tag `v*` spouští desktop build Win+Mac a publikuje jeden GitHub Release; ruční dispatch s volitelným `publish` / `draft`.
- Přepis: volitelné **rozpoznávání mluvčích** (whisper.cpp tinydiarize / `-tdrz`) — Nastavení → Rozpoznávání mluvčích; model `model-small-en-tdrz`; výstup `Speaker 1…N`.
- Přepis: automatická detekce CPU jader a doporučený počet whisper CPU vláken (`-t`); v Konfiguraci zobrazení HW a ruční override (`settings.json`).
- Audio: po převodu na WAV se finální `.txt` ukládá vedle **původní** nahrávky (`transcriptAnchorPath` / `finalizeTranscriptBesideSource`); UI upřesnění a ochrana před falešným „hotovo“ bez souboru.
- Přepis: tlačítko **Zastavit přepis** (`job:cancel`, ukončení whisper procesu); dialog při ukončení aplikace během jobu.
- Přepis: progress bar, odhad času, skrytí konzole whisper.cpp na Windows (`windowsHide` + pipe stderr).
- Menu Soubor: O aplikaci (verze, tvůrce z `package.json`).
- Packaged app uses whisper.cpp; dev default remains mock unless `HR_TRANSCRIBE_USE_WHISPER=1`.
- Dev setup script: `scripts/setup.mjs`.
- MVP monorepo: `@hr-transcribe/core`, `artifacts`, `stt`, Electron desktop app.
- JSON profiles (Apple Silicon, NVIDIA, AMD, Intel, CPU tiers), registry scaffold.
- Offline artifact import with SHA256 verification; whisper.cpp adapter.
- Docs: developer setup, acceleration matrix; build notes for runtime packs.
- Project scaffold: docs skeleton, AI rules, sample JSON profile, prompt pack, design spec.

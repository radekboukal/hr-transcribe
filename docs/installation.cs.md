# Instalace — HR Transcribe

> EN: [installation.md](./installation.md)

## Přehled

1. **Instalátor aplikace** — slim Electron balíček (NSIS/portable na Windows, DMG na macOS, AppImage na Linux). Neobsahuje whisper.cpp ani modely.
2. **První spuštění v aplikaci** — sekce *Připravenost přepisu*: stažení nebo import runtime packu a modelu podle detekovaného HW profilu.

## Postup pro HR

1. Nainstalujte aplikaci z distribuce IT (soubor z `npm run dist`, interní release, nebo [GitHub Releases](https://github.com/radekboukal/hr-transcribe/releases) u tagovaných buildů).
2. Spusťte aplikaci — zkontrolujte detekovaný HW profil.
3. V sekci připravenosti stáhněte pack + model, nebo použijte **Importovat** (ZIP z IT).
4. Přetáhněte audio, zvolte jazyk, klikněte **Přepsat**.

## Požadavky

- Není potřeba Python, CUDA toolkit, Homebrew ani Buzz.
- Přístup na interní GitHub pro stažení artefaktů, nebo offline ZIP se stejným obsahem jako v registru.
- GPU ovladače dle výrobce OS, pokud používáte GPU pack.

## Vývojáři

```bash
cd hr-transcribe
node scripts/setup.mjs
npm test
npm run dev
```

Zabalená aplikace používá whisper.cpp automaticky; `npm run dev` bez packů používá mock STT, nebo nastavte `HR_TRANSCRIBE_USE_WHISPER=1`.

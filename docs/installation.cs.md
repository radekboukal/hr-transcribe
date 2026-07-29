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

## macOS bez Apple Developer účtu

Oficiální podpis a notarizace vyžadují placený Apple Developer Program — **bez něj nejde** zajistit spuštění „jako běžná aplikace ze App Store“ po stažení z prohlížeče. Hláška **„aplikace je poškozena“** u DMG z GitHubu je u nepodepsaného buildu očekávaná (karanténa + Gatekeeper), ne chyba souboru. Tlačítko **Přesto otevřít** v Nastavení se u této varianty často neobjeví.

Doporučené možnosti:

| Možnost | Pro koho | Postup |
|---------|----------|--------|
| **A — lokální sestavení** | Mac s Node 20+ (vývojář / IT) | Klon repa, `node scripts/setup.mjs`, `npm run dist:mac -w @hr-transcribe/desktop`, spustit `.app` ze složky `apps/desktop/release/…` (bez stažení DMG z webu). |
| **B — DMG z release + skript** | HR uživatel po stažení DMG | Po přetažení do Aplikace spusťte v Terminálu skript `mac-unsigned-install.sh` z release (nebo z repa `scripts/`), viz níže. |
| **C — Windows** | Pokud Mac není nutný | Instalátor `.exe` z téhož release bez těchto omezení. |

**B — příkazy po instalaci z DMG:**

```bash
chmod +x ~/Downloads/mac-unsigned-install.sh   # cesta podle staženého souboru
~/Downloads/mac-unsigned-install.sh
```

Nebo ručně (stejný efekt):

```bash
xattr -cr "/Applications/HR Přepisovač.app"
```

Poté **pravé tlačítko → Otevřít** (první spuštění).

Distribuce přes firemní MDM / kopírování z interní složky (ne prohlížeč) může karanténu nepřidat — ověřte s IT.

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

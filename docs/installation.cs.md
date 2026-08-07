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

Oficiální podpis a notarizace vyžadují placený Apple Developer Program — **bez něj nejde** zajistit spuštění „jako běžná aplikace ze App Store“ po stažení z prohlížeče.

### Proč macOS hlásí „poškozena“ a chybí „Přesto otevřít“

macOS má dvě různé hlášky a je důležité je nezaměnit:

| Hláška | Znamená | Jde obejít z Nastavení? |
|--------|---------|--------------------------|
| „Aplikace **je poškozena** a nelze ji otevřít.“ | Podpis bundle je **neplatný** (nebo chybí). | **Ne** — tlačítko *Přesto otevřít* se vůbec nezobrazí. |
| „Apple **nemůže zkontrolovat**, zda neobsahuje škodlivý software.“ | Podpis je platný, ale není notarizovaný. | **Ano** — Nastavení systému → Soukromí a zabezpečení → *Přesto otevřít*. |

Předpřipravený Electron `.app` je od Electronu podepsaný ad-hoc. Jakmile ho electron-builder přejmenuje, přepíše `Info.plist` a vloží `app.asar`, je původní podpis **neplatný** → první varianta hlášky. Na Apple Silicon navíc kernel odmítne spustit binárku s neplatným podpisem, takže **samotné `xattr -cr` nestačí** — bundle je nutné znovu podepsat ad-hoc.

Od verze, která obsahuje `afterPack` hook v `apps/desktop/electron-builder.config.cjs`, se ad-hoc podpis provádí **automaticky při buildu**. Uživatel pak dostane jen druhou hlášku a *Přesto otevřít* v Nastavení funguje.

Doporučené možnosti:

| Možnost | Pro koho | Postup |
|---------|----------|--------|
| **A — lokální sestavení** | Mac s Node 20+ (vývojář / IT) | Klon repa, `node scripts/setup.mjs`, `npm run dist:mac -w @hr-transcribe/desktop`, spustit `.app` ze složky `apps/desktop/release/…` (bez stažení DMG z webu). |
| **B — DMG z release + skript** | HR uživatel po stažení DMG (nebo starší release bez ad-hoc podpisu) | Po přetažení do Aplikace spusťte v Terminálu skript `mac-unsigned-install.sh` z release (nebo z repa `scripts/`), viz níže. |
| **C — Developer ID** | Trvalé řešení pro širší distribuci | Apple Developer Program → certifikát *Developer ID Application* → doplnit secrets `CSC_LINK_MAC`, `CSC_KEY_PASSWORD_MAC`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`; workflow pak podepíše i notarizuje. |
| **D — Windows** | Pokud Mac není nutný | Instalátor `.exe` z téhož release bez těchto omezení. |

**B — příkazy po instalaci z DMG:**

```bash
chmod +x ~/Downloads/mac-unsigned-install.sh   # cesta podle staženého souboru
~/Downloads/mac-unsigned-install.sh
```

Ručně to **nedělejte přes `codesign --deep --sign -`**: takový podpis je sice platný, ale zahodí entitlements a aplikace pak po spuštění do půl sekundy spadne (`EXC_BREAKPOINT` / `SIGTRAP` v `ElectronMain`) — V8 bez `com.apple.security.cs.allow-jit` nedostane od jádra paměť pro JIT. Skript `mac-unsigned-install.sh` podepisuje s entitlements a ve správném pořadí (vnořený kód od nejhlubšího, pak celý bundle), proto použijte jeho.

Kontrola, že je bundle v pořádku:

```bash
codesign --verify --deep --strict --verbose=2 "/Applications/HR Přepisovač.app"
codesign --display --entitlements :- "/Applications/HR Přepisovač.app" | grep allow-jit
```

`codesign` je součástí Xcode Command Line Tools; pokud chybí: `xcode-select --install`.

Poté aplikaci spusťte **dvojklikem**. U macOS 15 (Sequoia) a novějších už *pravé tlačítko → Otevřít* Gatekeeper neobchází — po prvním pokusu o spuštění jděte do **Nastavení systému → Soukromí a zabezpečení → Přesto otevřít**.

Distribuce přes firemní MDM / kopírování z interní složky (ne prohlížeč) může karanténu nepřidat — ověřte s IT. Ad-hoc podpis je ale potřeba i tak.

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

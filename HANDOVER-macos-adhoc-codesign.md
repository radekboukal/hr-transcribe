# HANDOVER — macOS: „aplikace je poškozena“ (ad-hoc codesign)

> **DOPLNĚK po testu na Macu (2026-08-04).** Fix popsaný níže byl implementován a odstranil hlášku „poškozena“, ale zavedl nový pád: aplikace nastartovala a do půl sekundy spadla — `EXC_BREAKPOINT (SIGTRAP)` na `CrBrowserMain` v `ElectronMain` → V8 (M4, macOS 26.5). Příčina: `codesign --force --deep --sign -` **bez `--entitlements`** zahodí `com.apple.security.cs.allow-jit`, takže V8 nedostane od jádra JIT paměť a spadne na interní CHECK (`brk #0`).
>
> Platí tedy oproti textu níže: podepisovat **s entitlements**, **zvnějšku dovnitř** (nejdřív vnořený kód od nejhlubšího, pak bundle) a **nikdy `--deep`** — ani v `afterPack` hooku, ani v `mac-unsigned-install.sh`, ani v dokumentaci. `--options runtime` je v ad-hoc cestě zapnutý; s výše uvedenými entitlements nic neomezuje a odpovídá Developer ID buildu. Sekce 5 („Nezapínej `hardenedRuntime`“) se tím ruší — problém byla absence entitlements, ne hardened runtime. Build i CI teď ověřují přítomnost `allow-jit` v podpisu.

**Repo:** `hr-transcribe` (lokálně `C:\work\GIT\AI\hr-transcribe`)
**Branch:** vytvoř `fix/macos-adhoc-codesign` z `main`
**Rozsah:** 5 souborů, žádná změna runtime kódu aplikace
**Platforma pro test:** macOS runner v CI (na Windows/Linuxu je změna no-op)

---

## 1. Problém

Uživatel stáhne DMG z GitHub Releases (v1.0.1) a macOS hlásí:

> Aplikace „HR Přepisovač.app“ je poškozena a nelze ji otevřít. Položka by měla být přesunuta do koše.

V **Nastavení systému → Soukromí a zabezpečení** se u aplikace **neobjeví** tlačítko *Přesto otevřít*, takže uživatel nemá jak blokaci obejít. Stávající `scripts/mac-unsigned-install.sh` (jen `xattr -cr`) problém neřeší.

## 2. Diagnóza — přečti, než začneš měnit kód

Předpřipravený Electron `.app` je od Electronu podepsaný ad-hoc. Jakmile ho electron-builder přejmenuje (`Electron.app` → `HR Přepisovač.app`), přepíše `Info.plist` a vloží `app.asar`, přestane code directory hash odpovídat → podpis je **NEPLATNÝ**.

macOS má dvě různé hlášky a je zásadní je nepomíchat:

| Hláška | Znamená | *Přesto otevřít* v Nastavení? |
|---|---|---|
| „Aplikace **je poškozena** a nelze ji otevřít.“ | podpis **neplatný** | **Ne** — tlačítko se nezobrazí vůbec |
| „Apple **nemůže zkontrolovat**, zda neobsahuje škodlivý software.“ | podpis platný, chybí notarizace | **Ano** |

Dva důsledky, které vysvětlují, proč dosavadní workaround nefungoval:

1. `xattr -cr` odstraní jen karanténu. Neplatný podpis zůstane → hláška zůstane.
2. Na Apple Silicon kernel (AMFI) odmítne spustit binárku s neplatným podpisem **i bez karantény** → aplikace spadne / `killed: 9`.

**Cíl změny:** dostat build z levého řádku tabulky do pravého. Tedy bundle po zabalení znovu podepsat **ad-hoc** (`codesign --sign -`). Notarizace tím nevznikne — a to je OK, protože nenotarizovaná aplikace s platným podpisem se dá spustit přes *Přesto otevřít*.

`identity: null` v `mac` konfiguraci **není chyba a nech ho tam** — říká electron-builderu „nepodepisuj certifikátem“. Ad-hoc podpis řešíme až po zabalení hookem, aby zůstala zachovaná volitelná cesta s Developer ID.

## 3. Stav — co už je hotové

Čtyři z pěti souborů jsou už zapsané v `C:\work\GIT\AI\hr-transcribe` (necommitnuté). Ověř `git status` / `git diff`:

| Soubor | Stav |
|---|---|
| `apps/desktop/electron-builder.config.cjs` | ✅ zapsáno (2 117 → 5 171 B) |
| `scripts/mac-unsigned-install.sh` | ✅ zapsáno (590 → 2 453 B) |
| `docs/installation.cs.md` | ✅ zapsáno (2 908 → 4 806 B) |
| `docs/troubleshooting.cs.md` | ✅ zapsáno (1 528 → 2 147 B) |
| `.github/workflows/desktop-release.yml` | ❌ **chybí — dodělej** |

Pokud pracuješ v čerstvém klonu, kde nic zapsané není, aplikuj všech pět změn podle sekce 4.

## 4. Změny po souborech

### 4.1 `apps/desktop/electron-builder.config.cjs` — jádro fixu

Na začátek souboru přidat importy:

```js
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
```

Za výpočet `macNotarize` vložit ad-hoc podpis (celý blok je v repu už zapsaný, tady pro kontrolu / čerstvý klon):

```js
function codesign(args) {
  const res = spawnSync("codesign", args, { stdio: "inherit" });
  if (res.error) throw res.error;
  return res.status === 0;
}

// Vnořený kód se podepisuje od nejhlubšího; fallback, pokud `--deep` selže.
function nestedCodePaths(appPath) {
  const frameworks = path.join(appPath, "Contents", "Frameworks");
  if (!fs.existsSync(frameworks)) return [];
  const out = [];
  for (const entry of fs.readdirSync(frameworks)) {
    const full = path.join(frameworks, entry);
    if (entry.endsWith(".app")) {
      out.push(...nestedCodePaths(full), full);
    } else if (
      entry.endsWith(".framework") ||
      entry.endsWith(".dylib") ||
      entry.endsWith(".node")
    ) {
      out.push(full);
    }
  }
  return out;
}

function adhocSignMac(context) {
  if (context.electronPlatformName !== "darwin") return;
  if (process.platform !== "darwin") return;   // codesign existuje jen na macOS
  if (macSigning) return;                      // Developer ID řeší electron-builder

  const appPath = path.join(
    context.appOutDir,
    `${context.packager.appInfo.productFilename}.app`,
  );

  if (!codesign(["--force", "--deep", "--sign", "-", appPath])) {
    for (const nested of nestedCodePaths(appPath)) {
      if (!codesign(["--force", "--sign", "-", nested])) {
        throw new Error(`Ad-hoc podpis selhal: ${nested}`);
      }
    }
    if (!codesign(["--force", "--sign", "-", appPath])) {
      throw new Error(`Ad-hoc podpis selhal: ${appPath}`);
    }
  }

  if (!codesign(["--verify", "--strict", "--verbose=2", appPath])) {
    throw new Error(`Ad-hoc podpis se nepodařilo ověřit: ${appPath}`);
  }
}
```

A do exportovaného objektu, hned za `extraResources`:

```js
  afterPack: adhocSignMac,
```

Návrhová rozhodnutí, která **neměň bez důvodu**:

- **`afterPack`, ne `afterSign`.** Při `identity: null` electron-builder podepisování přeskočí, takže `afterSign` se nespustí. `afterPack` běží před tvorbou DMG, takže se ad-hoc podpis dostane i do DMG.
- **Tři guardy.** `electronPlatformName !== "darwin"` (Windows/Linux target), `process.platform !== "darwin"` (zip build z jiného OS — `codesign` tam neexistuje), `macSigning` (nezasahovat do pravého Developer ID podpisu).
- **Fallback přes `nestedCodePaths`.** `--deep` na Electron bundlech někdy selže; fallback podepíše vnořené části od nejhlubší a pak celý bundle — stejné pořadí, jaké používá `@electron/osx-sign`.
- **`--verify --strict` na konci shodí build.** Tichý build s neplatným podpisem je horší než červené CI.

### 4.2 `scripts/mac-unsigned-install.sh`

Doplněno: `codesign --force --deep --sign -` (ne jen `xattr`), kontrola dostupnosti `codesign` s odkazem na `xcode-select --install`, odmítnutí cesty pod `/Volumes/*` (připojený DMG je read-only), fallback na vnořené části, závěrečné `--verify` s exit code.

**Pozor na konce řádků:** soubor musí zůstat **LF**. S CRLF ho macOS bash odmítne (`bad interpreter`). Ostatní čtyři soubory mají v pracovní kopii CRLF — respektuj to, jinak vznikne diff přes celý soubor.

### 4.3 `.github/workflows/desktop-release.yml` — **TOHLE ZBÝVÁ**

Přiložený `desktop-release.yml.patch` aplikuj přes `git apply`, nebo ručně dvě změny:

**(a)** Nový krok hned za `Verify packaged UI assets` (před `Attach macOS unsigned install helper`):

```yaml
      - name: Verify macOS signature
        if: matrix.os == 'macos-latest'
        working-directory: apps/desktop
        # Bundle musí mít PLATNÝ podpis (ad-hoc stačí). Bez něj macOS hlásí
        # „aplikace je poškozena“ a Nastavení nenabídne „Přesto otevřít“.
        run: |
          set -euo pipefail
          found=0
          while IFS= read -r app; do
            found=1
            echo "== $app"
            codesign --verify --strict --verbose=2 "$app"
            codesign --display --verbose=2 "$app" 2>&1 |
              grep -E 'Signature|Identifier|TeamIdentifier' || true
          done < <(find release -maxdepth 2 -name '*.app' -type d)
          test "$found" -eq 1
```

`test "$found" -eq 1` je tam schválně: kdyby se `.app` nenašel, krok nesmí projít jako „zeleně nic neověřeno“.

**(b)** V jobu `release` přepsat sekci `### macOS (nepodepsaný build)` v `body:` na postup „dvojklik → Nastavení → Přesto otevřít“, s poznámkou pro starší release. Přesný text je v patchi.

### 4.4 `docs/installation.cs.md`, `docs/troubleshooting.cs.md`

Tabulka „poškozena vs. nemůže zkontrolovat“, oba příkazy (`xattr` **i** `codesign`), nová možnost **C — Developer ID** se seznamem secrets, tři nové řádky v troubleshooting tabulce. Poznámka pro obsah: na macOS 15 (Sequoia) a novějších **pravé tlačítko → Otevřít Gatekeeper už neobchází** — starý návod „pravé tlačítko → Otevřít“ je v dokumentaci opravený, nevracej ho.

EN varianty (`docs/installation.md`, `docs/troubleshooting.md`) jsem **neupravoval** — pokud je držíte v páru, dopřelož; není to blokující.

## 5. Co NEDĚLAT

- ❌ Neměň `identity: null` na `identity: "-"`. Podpora ad-hoc přes tuto volbu není v electron-builderu 25.x spolehlivá; hook je deterministický.
- ❌ Nezapínej `hardenedRuntime: true` pro nepodepsaný build. Bez entitlements rozbije Electronu JIT. Nech `hardenedRuntime: macSigning`.
- ❌ Neodstraňuj `gatekeeperAssess: false`. `spctl` ad-hoc podpis odmítne a build by padal.
- ❌ Neřeš to přepnutím DMG → ZIP. Karanténa i neplatný podpis se přenášejí stejně, obal s tím nesouvisí.
- ❌ Nepiš `mac-unsigned-install.sh` s CRLF.

## 6. Verifikace

Statické (jde i na Windows/Linuxu):

```bash
node --check apps/desktop/electron-builder.config.cjs
bash -n scripts/mac-unsigned-install.sh
python -c "import yaml;yaml.safe_load(open('.github/workflows/desktop-release.yml'))"
```

Hook se dá otestovat bez macOS — podstrč falešný `codesign` do PATH, vyrob prázdný `.app` a zavolej `cfg.afterPack(...)` s `Object.defineProperty(process,'platform',{value:'darwin'})`. Ověř tři scénáře: (1) úspěšný `--deep`, (2) selhání `--deep` → fallback podepíše vnořené části od nejhlubší, (3) no-op na `process.platform !== 'darwin'` i na `electronPlatformName: 'win32'`. Všechny tři už takto proběhly.

Reálné (jen macOS / CI):

```bash
npm run dist:mac -w @hr-transcribe/desktop
codesign --verify --strict --verbose=2 "apps/desktop/release/mac-arm64/HR Přepisovač.app"
codesign --display --verbose=2 "apps/desktop/release/mac-arm64/HR Přepisovač.app"   # čekej: Signature=adhoc
```

## 7. Akceptační kritéria

1. `npm run dist:mac` na macOS projde a `codesign --verify --strict` na obou `.app` (arm64 + x64) je bez chyby, `Signature=adhoc`.
2. CI krok *Verify macOS signature* je zelený; když se ad-hoc podpis rozbije, build **padne** (ne varování).
3. Windows job je změnou nedotčený.
4. Když jsou nastavené secrets `CSC_LINK_MAC` + `CSC_KEY_PASSWORD_MAC`, hook se nespustí a podepisuje electron-builder (Developer ID cesta zůstává funkční).
5. Stažené DMG na Apple Silicon: **už ne** „je poškozena“, ale „Apple nemůže zkontrolovat…“, a v Nastavení → Soukromí a zabezpečení **je** *Přesto otevřít*.

Bod 5 je jediný, který nelze ověřit v CI — potřebuje ruční test na Macu. Zadavatel Mac k dispozici nemá, takže to nech jako explicitní úkol pro toho, kdo Mac má, a nevydávej to za ověřené.

## 8. Commit

```
fix(macos): ad-hoc codesign packaged app so Gatekeeper offers Open Anyway
```

Po merge tag `v1.0.2` → workflow vyrobí nové DMG. `docs/changelog.md` jsem needitoval — přidej řádek podle konvence repa.

## 9. Volitelný navazující krok (mimo rozsah)

Trvalé řešení bez terminálu a bez *Přesto otevřít* = Apple Developer Program (99 USD/rok) → certifikát *Developer ID Application* → secrets `CSC_LINK_MAC`, `CSC_KEY_PASSWORD_MAC`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`. Workflow i konfigurace to už podporují, stačí doplnit secrets — žádná změna kódu.

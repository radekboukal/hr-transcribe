# Changelog — Přepisovač

## Unreleased

## 2.1.1 — 2026-08-07

- CI/release: `npm ci` na runneru padal na `E401 Unable to authenticate, need: BASIC realm="Sonatype Nexus Repository Manager"`. Lokální `npm install` za firemní proxy zapsal do `package-lock.json` 269 `resolved` URL směřujících na interní Nexus (`repo.plus4u.net`); `npm ci` stahuje tarbally přesně z těchto adres a `npm_config_registry` je nepřepíše. Nový krok `Normalize lockfile registry` spustí `scripts/normalize-lock-registry.mjs`, který před instalací přepíše hostname na `registry.npmjs.org` — všechny balíčky jsou veřejné a `integrity` hashe zůstávají v platnosti.

## 2.1.0 — 2026-08-07

- **Bezpečnost: Electron 33.4.11 → 43.3.0.** Linie 33 je EOL a už opravy nedostane; hlášené zranitelnosti (mimo jiné CVE-2026-34774, CVE-2026-34771, CVE-2026-34775, CVE-2026-34779, CVE-2026-70601, CVE-2026-70598) jsou opravené až v 38.8.6 / 39.8.x. Protože i linie 38 a 39 jsou EOL, aplikace jde rovnou na nejnovější podporovanou 43.3.0 — čistou vůči všem známým advisories. Použité API (`app`, `BrowserWindow`, `clipboard`, `dialog`, `ipcMain`, `Menu`, `shell`) se nemění, whisper.cpp i llama.cpp běží dál jako samostatné procesy, takže se nic nepřekládá proti nové ABI.
- **macOS 12 (Monterey) je nově minimum** — Chromium v Electronu 43 už macOS 11 nepodporuje.
- Balení: `electron-builder` 25.1.8 → 26.15.7 (starší verze Electron 43 nezabalí).

## 2.0.1 — 2026-08-07

- CI/release: skripty `dist`, `dist:host`, `dist:win` a `dist:mac` volají electron-builder s `--publish never`. Na tagu `v*` si electron-builder jinak sám usoudil, že má publikovat („artifacts will be published, reason=tag is defined“), a spadl na `GitHub Personal Access Token is not set` — přestože instalátory už byly hotové. Release vytváří samostatný job přes `softprops/action-gh-release`, electron-builder do publikace zasahovat nemá.

## 2.0.0 — 2026-08-07

- **Přejmenování z „HR Přepisovač“ na „Přepisovač“.** Aplikace už není vázaná na HR — slouží k přepisu libovolných nahrávek do textu s možností shrnutí. Přejmenováno napříč repem: npm scope `@hr-transcribe/*` → `@prepisovac/*`, appId `com.unicorn.hr-transcribe` → `com.radekboukal.prepisovac`, preload bridge `window.hrTranscribe` → `window.prepisovac`, proměnná prostředí `HR_TRANSCRIBE_USE_WHISPER` → `PREPISOVAC_USE_WHISPER`, log `hr-transcribe.log` → `prepisovac.log`, GitHub projekt `radekboukal/prepisovac`.
- **Změna složky s daty.** Electron název aplikace je nově `Prepisovac` (`app.setName`), takže data jsou v `%APPDATA%\Prepisovac` (dřív `%APPDATA%\@hr-transcribe\desktop`), na macOS `~/Library/Application Support/Prepisovac`. Nastavení ani stažené packy a modely se **nepřenesou samy** — po instalaci buď stáhněte znovu, nebo obsah staré složky zkopírujte do nové. Název je záměrně bez diakritiky, aby cesty předávané whisper.cpp zůstaly ASCII.
- **Nová ikona** — vlna zvuku přecházející v řádky textu. Generuje se skriptem `apps/desktop/build/make-icon.mjs` (bez závislostí), takže je reprodukovatelná.
- **O aplikaci**: autor Radek Boukal a odkaz na GitHub projekt; odstraněny odkazy na Unicorn / Unicorn Software Factory a hlášku „kontaktujte IT“ nahradilo nahlášení issue na GitHubu. Odkaz se otevírá přes nový IPC `shell:openExternal`, který přijme jen adresu projektu.
- **Neutrální texty a prompty**: úvodní prompt pro whisper i prompt pro shrnutí (lokální i v `prompts/`) už nepopisují pracovní pohovor, ale obecnou nahrávku. Osnova shrnutí je nově Shrnutí / Hlavní body / Rozhodnutí a úkoly / Otevřené otázky. Slovník vlastních jmen, popisky v Konfiguraci a dokumentace CS+EN přeformulovány stejným směrem; odkazy na uuAiChat nahrazeny obecným „AI chat“ a „interní GitHub“ obyčejným GitHubem.

## 1.1.1 — 2026-08-07

- CI/release: aktualizovány GitHub Actions na runtime Node 24 — `actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-artifact@v7`, `actions/download-artifact@v8`, `softprops/action-gh-release@v3`. Runnery už Node 20 jen emulují a hlásí deprecation; s novými verzemi je log čistý. Token pro publikaci release se předává vstupem `token` (v3 už nečte `GITHUB_TOKEN` z `env`).
- CI: **zrušen workflow `ci.yml`** — nepoužíval se a spouštěl se na branch `main`, který v repu neexistuje (hlavní branch je `master`), takže na push nikdy neběžel. Testy zůstávají součástí desktop release buildu.
- Release: odkazy v textu release (changelog, `installation.cs.md`) míří na `blob/master` místo neexistujícího `blob/main` — dřív vracely 404.

## 1.1.0 — 2026-08-07

- Přepis: **ořez ticha (Silero VAD)** — whisper.cpp `--vad` s modelem `model-vad-silero-v5` (0,9 MB). U pohovorů obvykle zkrátí dekódované audio o 30–50 % a potlačí halucinace v tichu. Zapnuto ve výchozím stavu, vypínatelné v Konfiguraci. Chybějící VAD model přepis nezablokuje — jen se neořezává.
- Přepis: **náročnost dekódování** (`smart` / `quality` / `balanced` / `fast`) mapovaná na `--beam-size`, `--best-of`, `--temperature`. `smart` volí podle délky nahrávky (do 10 min beam 8, do 25 min beam 5, delší beam 3). Profil může první pokus přepsat přes `whisper.decode`.
- Přepis: **slovník vlastních jmen** předávaný whisperu přes `--prompt` spolu s doménovým promptem pro pohovory. Nejvíc pomáhá u jmen uchazečů a interní terminologie.
- Přepis: **detekce poškozeného výsledku a opakování** — prázdný text, téměř nulový počet znaků na sekundu audia nebo dokola stejná věta spustí další pokus s vyšší teplotou. U nahrávek nad 25 min je povolen jeden opakovaný pokus, jinak dva.
- Audio: **vyrovnání hlasitosti** (`loudnorm` / `speechnorm` / vypnuto) a převod na 16 kHz mono WAV se nově dělá **před každým přepisem**, ne až po selhání. Výsledek se cachuje podle obsahu souboru a nastavení; selhání ffmpeg přepis nezablokuje.
- Akcelerace: profily deklarují **řetěz balíčků** (CUDA 12 → CUDA 11 → BLAS → CPU, Metal → CPU) a aplikace použije první nainstalovaný. Doplněny registry položky pro `whisper-win-x64-cuda12`, `cuda11` a `blas` z oficiálních releases whisper.cpp v1.9.1. Vulkan a Metal packy je stále nutné sestavit interně — do té doby profil degraduje a Konfigurace náhradu vypíše.
- Přepis: **fronta pro dávkové zpracování** — výběr více souborů nebo přetažení více nahrávek zařadí přepisy do fronty, která běží po jednom. Průběh, zrušení jednotlivé položky i celé fronty, odkaz na výsledný přepis u každé nahrávky.
- Rozpoznávání mluvčích: **varování u neanglických nahrávek**. Model `model-small-en-tdrz` nese váhy `small.en`, takže zapnutá diarizace nahradí multijazyčný model profilu anglickým a českou řeč přepíše jako angličtinu. Hlavní okno u volby jazyka varuje, když je diarizace zapnutá a jazyk není angličtina; okno Rozpoznávání mluvčích to uvádí přímo u přepínače a job to zapisuje do logu.
- Shrnutí: volitelné **plně lokální shrnutí přepisu** přes llama.cpp jako runtime pack (bez nativního modulu, stejný princip jako whisper packy). Přepis tak nemusí opustit počítač. Vyžaduje 16 GB RAM a stažení ~5 GB modelu; ve výchozím stavu vypnuto.

- macOS: opraven pád aplikace hned po spuštění (`EXC_BREAKPOINT`/`SIGTRAP` v `ElectronMain`, Apple Silicon / macOS 26). Ad-hoc podpis se dělal přes `codesign --deep --sign -` bez `--entitlements`, což zahodilo `com.apple.security.cs.allow-jit` a V8 nedostal paměť pro JIT. Nově se podepisuje zvnějšku dovnitř s entitlements (`afterPack` i `mac-unsigned-install.sh`) a build/CI kontroluje, že je allow-jit v podpisu.
- macOS desktop release: ad-hoc `codesign` po zabalení (`afterPack` v `electron-builder.config.cjs`) — platný podpis místo neplatného po přebalení Electronu; Gatekeeper pak nabídne *Přesto otevřít* místo „aplikace je poškozena“.
- Desktop release workflow: CI krok `Verify macOS signature` (`codesign --verify --strict`); release text s postupem přes Nastavení → Soukromí a zabezpečení.
- macOS bez Apple Developer: `mac-unsigned-install.sh` doplňuje `xattr -cr` o ad-hoc podpis a ověření; CS dokumentace (`installation.cs.md`, `troubleshooting.cs.md`) rozlišuje hlášky „poškozena“ vs „Apple nemůže zkontrolovat“.
- Desktop packaging: odstraněno `asarUnpack` (kolize s npm workspace junctiony `@prepisovac/*` → `packages/*`; electron-builder `getRelativePath` crash na Win/Mac). Renderer CSS zůstává inline; z ASAR se vynechávají `.d.ts` / source mapy.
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
- Packaged app uses whisper.cpp; dev default remains mock unless `PREPISOVAC_USE_WHISPER=1`.
- Dev setup script: `scripts/setup.mjs`.
- MVP monorepo: `@prepisovac/core`, `artifacts`, `stt`, Electron desktop app.
- JSON profiles (Apple Silicon, NVIDIA, AMD, Intel, CPU tiers), registry scaffold.
- Offline artifact import with SHA256 verification; whisper.cpp adapter.
- Docs: developer setup, acceleration matrix; build notes for runtime packs.
- Project scaffold: docs skeleton, AI rules, sample JSON profile, prompt pack, design spec.

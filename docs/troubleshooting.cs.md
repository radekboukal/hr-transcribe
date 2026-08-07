# Řešení problémů — HR Transcribe

> EN: [troubleshooting.md](./troubleshooting.md)

| Projev | Co zkusit |
|--------|-----------|
| Stažení packu selže | VPN / přístup na interní GitHub; **Import ze souboru** |
| OOM / velmi pomalý přepis | Menší model (profil 8 GB / cpu-only) |
| CUDA pack spadne za běhu | Vulkan nebo CPU pack |
| Neznámý formát audia | Přípona mimo seznam: wav, mp3, m4a, aac, ogg, opus, flac, webm, caf, 3gp, amr, mp4, wma, aif/aiff — převeďte ručně nebo použijte jiný soubor |
| Přepis selže / prázdný výsledek | Zkontrolujte jazyk cs/en; v kroku 1 musí být stažený **ffmpeg**; potvrďte dialog **Převést na WAV** |
| Po převodu nevidím TXT u nahrávky | Po úspěšném přepisu je `.txt` vedle **původního** souboru (`pohovor.txt` u `pohovor.m4a`). Otevřete odkaz ve výsledku nebo složku nahrávky — ne hledat v AppData |
| macOS: „aplikace je poškozena“ po stažení z GitHubu | Neplatný podpis po přebalení, ne vadný soubor. Nutná **karanténa + ad-hoc podpis s entitlements**: spusťte `mac-unsigned-install.sh` z release — [installation.cs.md](./installation.cs.md#macos-bez-apple-developer-účtu). Samotné `codesign --deep --sign -` nepoužívejte, viz řádek níže |
| macOS: v Nastavení → Soukromí a zabezpečení není „Přesto otevřít“ | U hlášky „poškozena“ se tlačítko nezobrazuje vůbec — objeví se až u „Apple nemůže zkontrolovat…“, tedy po ad-hoc podpisu, a to po prvním pokusu o spuštění |
| macOS: aplikace po spuštění hned zmizí / `killed: 9` | Apple Silicon odmítá binárku s neplatným podpisem i bez karantény — spusťte `mac-unsigned-install.sh` (viz výše) |
| macOS: aplikace se spustí a hned spadne, crash log `EXC_BREAKPOINT (SIGTRAP)` v `ElectronMain` | Podpis je platný, ale **chybí entitlements** — bez `com.apple.security.cs.allow-jit` nedostane V8 paměť pro JIT a spadne na interní kontrole. Vzniká to po ručním `codesign --deep --sign -` bez `--entitlements`. Ověřte `codesign --display --entitlements :- "/Applications/HR Přepisovač.app" \| grep allow-jit` a přepodepište skriptem `mac-unsigned-install.sh` |
| Rozbité UI (překrývající se text, průhledná konfigurace) po instalaci z Actions | Stáhněte **nový** build po opravě inline CSS, nebo lokálně `npm run dist:win -w @hr-transcribe/desktop`; starší CI artefakty mohly nenačíst `styles.css` z ASAR |
| Špatná kvalita jazyka | Nastavit jazyk explicitně `cs` / `en` |

_Status: rozšířeno o formáty a převod._
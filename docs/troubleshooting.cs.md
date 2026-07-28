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
| Špatná kvalita jazyka | Nastavit jazyk explicitně `cs` / `en` |

_Status: rozšířeno o formáty a převod._
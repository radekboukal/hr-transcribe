# Uživatelský návod — Přepisovač

> EN: [user-guide.md](./user-guide.md)

## Co aplikace dělá

Přepíše nahrávku do textu **na vašem počítači**. Shrnutí můžete vytvořit rovnou v aplikaci, nebo text zkopírovat s připraveným promptem do libovolného AI chatu.

## Základní postup

1. Otevřete aplikaci — zkontrolujte sekci **Připravenost přepisu** (runtime pack + model pro váš HW profil).
2. Pokud chybí pack nebo model, použijte **Stáhnout** (GitHub Releases) nebo **Importovat** (ZIP ze souboru).
3. Přetáhněte audio do vyznačené oblasti, nebo klikněte **Vybrat soubor**. Podporované přípony: wav, mp3, m4a, aac, ogg, opus, flac, webm, caf, 3gp, amr, aif, aiff, mp4, wma.
4. Zvolte jazyk: **čeština** (výchozí) nebo **angličtina**.
5. Potvrďte navrhovaný HW profil (nebo vyberte jiný) — stav packu/modelu a **ffmpeg** (pro případný převod) se podle profilu obnoví.
6. Klikněte **Přepsat** a počkejte. Během přepisu můžete použít **Zastavit přepis** (přepis se ukončí; pokračování od místa zastavení zatím není k dispozici).
7. **Zkopírujte** přepis (nebo „prompt + přepis“) a vložte do AI chatu. Odkaz pod výsledkem otevře soubor `.txt` na disku.

## Konfigurace (menu)

V okně **Konfigurace hardware a profilů** můžete:

- Zkontrolovat detekovaný hardware (CPU jádra, GPU, RAM) a případně **přepsat HW profil** přepisu.
- Nastavit **CPU vlákna pro whisper.cpp** (`-t`):
  - **Automaticky** — aplikace dopočítá doporučený počet podle počtu jader a typu akcelerace profilu (CPU vs. Metal/CUDA/Vulkan), přičemž nechá jedno jádro volné pro systém a aplikaci.
  - **Vlastní počet** — ruční hodnota (omezená podle počítače).
- Whisper používá CPU vlákna i při GPU akceleraci; hlavní zátěž na GPU běží mimo tento počet.

V okně **Rozpoznávání mluvčích** (Nastavení → Rozpoznávání mluvčích…) můžete zapnout tinydiarize (`-tdrz`): přepis označí úseky jako `Speaker 1`, `Speaker 2`… Počet mluvčích se odvodí z nahrávky. Vyžaduje model `model-small-en-tdrz` (experimentální; nejlépe angličtina — u češtiny může být kvalita přepisu nižší).

Nastavení se ukládá do `settings.json` v datové složce aplikace.

## Kde najdu soubor s přepisem

- Po běžném přepisu: ve **stejné složce** jako audio, název `{název bez přípony}.txt` (např. `porada.m4a` → `porada.txt`).
- Pokud aplikace nabídla **Převést na WAV** a přepis po převodu proběhl úspěšně, `.txt` je opět **vedle původní nahrávky** (ne v datové složce aplikace). Dočasný WAV zůstává jen v cache aplikace.

## Převod na WAV

- Nabízí se, když přepis selže kvůli formátu/kodeku (ne při úplně nepodporované příponě).
- Vyžaduje stažený **ffmpeg** v kroku 1 („Stáhnout potřebné soubory“).

## Tipy

- Klidná místnost a srozumitelný mikrofon.
- Audio nahrávku neposílejte do veřejných AI / cloudových přepisovacích služeb.
- Zabalená aplikace používá whisper.cpp; ve vývoji bez packů může běžet ukázkový mock režim (viz vývojářská dokumentace).

# Zrcadlení artefaktů na GitHub — HR Transcribe

> EN: [artifact-mirror.md](./artifact-mirror.md)

Aplikace stahuje runtime packy a modely z **vašeho** GitHub repozitáře (`config/registry.json` → `baseUrl`). Oficiální soubory jsou u [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) (release **v1.9.1**) a modelů na [Hugging Face ggerganov/whisper.cpp](https://huggingface.co/ggerganov/whisper.cpp). Níže je postup, jak je zkopírovat na vlastní GitHub (firemní nebo osobní).

## 1. Repozitář a release

1. Vytvořte prázdný repo, např. `hr-transcribe-artifacts` (veřejný nebo privátní podle IT).
2. V `hr-transcribe/config/registry.json` nahraďte `YOUR_GITHUB_USER` skutečným vlastníkem:

   `https://github.com/VASE_ORG/hr-transcribe-artifacts`

3. V GitHubu vytvořte **dva release** (tagy musí sedět s registry):

   | Tag | Účel |
   |-----|------|
   | `runtime-v1` | whisper.cpp binárky (ZIP / tar.gz) |
   | `models-v1` | soubory `ggml-*.bin` |

## 2. Windows — runtime pack

| Položka v registry | Soubor na release `runtime-v1` |
|--------------------|--------------------------------|
| `whisper-win-x64-cpu` | `whisper-win-x64-cpu.zip` |

**Zdroj (oficiální):**

[whisper-bin-x64.zip](https://github.com/ggml-org/whisper.cpp/releases/download/v1.9.1/whisper-bin-x64.zip)

**Postup:**

1. Stáhněte `whisper-bin-x64.zip`.
2. **Přejmenujte** na `whisper-win-x64-cpu.zip` (obsah neměňte).
3. Nahrajte jako asset k release `runtime-v1`.

SHA256 (ověření v registry): `7d8be46ecd31828e1eb7a2ecdd0d6b314feafd82163038ab6092594b0a063539`

## 3. Linux — runtime pack

| Položka | Soubor na release |
|---------|-------------------|
| `whisper-linux-x64-cpu` | `whisper-linux-x64-cpu.tar.gz` |

**Zdroj:**

[whisper-bin-ubuntu-x64.tar.gz](https://github.com/ggml-org/whisper.cpp/releases/download/v1.9.1/whisper-bin-ubuntu-x64.tar.gz)

Přejmenujte na `whisper-linux-x64-cpu.tar.gz` a nahrajte.

SHA256: `f3bf3b4369a99b54665b0f19b88483b30de27f25963b0414235dea03198515c5`

## 4. macOS — runtime packy

Oficiální release **v1.9.1** neobsahuje hotový ZIP s CLI pro Apple Silicon (jen xcframework). Packy `whisper-darwin-arm64-metal` a `whisper-darwin-arm64-cpu` musíte **sestavit** podle [scripts/build-whisper-pack.md](../scripts/build-whisper-pack.md), spočítat SHA256 a nahrát na `runtime-v1` pod očekávanými názvy souborů z registry.

## 5. Modely (release `models-v1`)

Stáhněte z Hugging Face a nahrajte **pod stejným názvem** jako v registry:

| ID modelu | Soubor na release | URL |
|-----------|-------------------|-----|
| `model-small` | `ggml-small.bin` | https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin |
| `model-medium` | `ggml-medium.bin` | https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-medium.bin |
| `model-large-v3-q5` | `ggml-large-v3-q5_0.bin` | https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-q5_0.bin |

SHA256 jsou už v `config/registry.json` (stejné jako u upstream souborů).

**Velikosti (orientačně):** small ~466 MB, medium ~1,5 GB, large-v3-q5 ~1,1 GB — upload přes prohlížeč nebo [GitHub CLI](https://cli.github.com/).

## 6. Ověření SHA256 (volitelné)

Po vlastní úpravě archivu přepočítejte hash a aktualizujte registry:

```powershell
# Windows PowerShell
Get-FileHash .\whisper-win-x64-cpu.zip -Algorithm SHA256
```

```bash
sha256sum ggml-medium.bin
```

## 7. GitHub CLI — příklad uploadu

```bash
gh release create runtime-v1 --repo YOUR_GITHUB_USER/hr-transcribe-artifacts --title "Runtime v1" --notes "whisper.cpp v1.9.1 mirrors"
gh release upload runtime-v1 whisper-win-x64-cpu.zip --repo YOUR_GITHUB_USER/hr-transcribe-artifacts

gh release create models-v1 --repo YOUR_GITHUB_USER/hr-transcribe-artifacts --title "Models v1"
gh release upload models-v1 ggml-small.bin ggml-medium.bin ggml-large-v3-q5_0.bin --repo YOUR_GITHUB_USER/hr-transcribe-artifacts
```

## 8. Znovu sestavit aplikaci

Po úpravě `registry.json`:

```bash
cd hr-transcribe
npm run build
npm run dist
```

Nainstalovaná aplikace nejdřív zkusí mirror na `{baseUrl}`; pokud release neexistuje nebo `baseUrl` je stále placeholder `YOUR_GITHUB_USER`, stáhne z `upstream.url` v registry (viz pole u každého packu/modelu).

## 9. Bez GitHubu

V aplikaci lze použít **Importovat** (ZIP modelu / ZIP nebo tar.gz packu) — soubory z upstream lze importovat přímo bez přejmenování (Windows ZIP z whisper.cpp release funguje; ověření SHA při importu je vypnuté).

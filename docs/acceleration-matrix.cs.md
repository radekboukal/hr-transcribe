# Matice akcelerace

> EN: [acceleration-matrix.md](./acceleration-matrix.md)

Každý profil deklaruje **řetěz balíčků**: nejdřív akcelerovaný, pak náhrady, vždy zakončeno
CPU packem podle OS. Aplikace stahuje první položku a spouští první skutečně nainstalovanou,
takže chybějící GPU pack způsobí degradaci, ne chybu (`resolvePackChainForOs`
+ `selectInstalledPackId`).

| Platforma | Akcelerace | Řetěz balíčků | Model (referenční) | Dostupnost upstream |
|-----------|------------|---------------|--------------------|---------------------|
| win32 x64 + NVIDIA | CUDA | `whisper-win-x64-cuda12` → `cuda11` → `blas` → `cpu` | model-medium / large-v3-q5 | **Publikováno** — `whisper-cublas-12.4.0-bin-x64.zip` (647 MB), `whisper-cublas-11.8.0-bin-x64.zip` (266 MB) |
| win32 x64 + AMD/Intel | Vulkan | `whisper-win-x64-vulkan` → `blas` → `cpu` | model-small | **Nutno sestavit** — upstream Vulkan build nevydává |
| win32 x64 | CPU | `whisper-win-x64-blas` → `cpu` | model-medium / small | **Publikováno** — `whisper-blas-bin-x64.zip` (20 MB) |
| darwin arm64 | Metal | `whisper-darwin-arm64-metal` → `whisper-darwin-arm64-cpu` | model-medium / large-v3-q5 | **Nutno sestavit** — upstream dodává jen xcframework |
| linux x64 + NVIDIA | CUDA | `whisper-linux-x64-cuda12` → `whisper-linux-x64-cpu` | model-medium | **Nutno sestavit** |
| linux x64 | CPU | `whisper-linux-x64-cpu` | model-medium / small | **Publikováno** — `whisper-bin-ubuntu-x64.tar.gz` |

Balíčky označené *Nutno sestavit* mají v [`config/registry.json`](../config/registry.json)
`sha256: REPLACE_AFTER_BUILD`; sestavte je podle
[`scripts/build-whisper-pack.md`](../scripts/build-whisper-pack.md) a nahrajte na interní mirror.
Do té doby profily běží na další položce řetězu a okno Konfigurace u položky *Přepisovací
nástroj* náhradu vypíše.

Flash attention je ve whisper.cpp v1.9.1 zapnutá ve výchozím stavu (`flash_attn = true`),
proto žádný profil `-fa` explicitně nepředává.

## Doplňkové artefakty

| Artefakt | Id | Velikost | K čemu |
|----------|----|----------|--------|
| Silero VAD | `model-vad-silero-v5` | 0,9 MB | Ořez ticha před dekódováním (`--vad`) |
| tinydiarize | `model-small-en-tdrz` | ~500 MB | Označení mluvčích; **model jen pro angličtinu** |
| llama.cpp | `llama-*` | 50–400 MB | Runtime pro lokální shrnutí |
| Model shrnutí | `model-llm-summary-cs` | 4,7 GB | Qwen2.5-7B-Instruct Q4_K_M |

Propustnost na M3 16 GB / medium: _čeká na první Metal pack._

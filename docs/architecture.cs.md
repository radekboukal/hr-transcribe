# Architektura — Přepisovač

> EN: [architecture.md](./architecture.md)

## Účel

Offline přepis nahrávek do textu. Audio zůstává na zařízení; souhrn **přepisu** se dělá lokálně (llama.cpp), nebo vložením textu do libovolného AI chatu.

## Kontext

```
[Audio] → [Electron app] → [Validace přípony + volitelný probe]
     → [Detekce HW + JSON profil]
     → [Runtime pack + model + ffmpeg z GitHub Releases]
     → [whisper.cpp] → [TXT vedle vstupního audia]
     → (při selhání) [ffmpeg → WAV v cache] → [whisper] → [TXT vedle původní nahrávky]
     → [Lokální shrnutí, nebo vložení do AI chatu s prompt packem]
```

## Kontejnery

- **Desktop** (`apps/desktop`): UI, schránka, dialogy.
- **Core** (`packages/core`): detekce HW, match profilů, orchestrace.
- **STT** (`packages/stt`): pluggable `SttBackend`; default `WhisperCppBackend`.
- **Artifacts** (`packages/artifacts`): download/import/ověření packů a modelů.

## Bezpečnostní hranice

- STT: pouze lokálně.
- Síť: jen registry artefaktů (GitHub Releases) nebo offline import.
- Externí AI chat: pouze text přepisu, nikdy audio.

## Rozšiřitelnost

Nová akcelerace / engine = nový runtime pack + záznam v registry + volitelně nový `SttBackend`. UX beze změny.

_Status: doplněn audio pipeline včetně převodu._

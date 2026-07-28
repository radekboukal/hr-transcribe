# Architektura — HR Transcribe

> EN: [architecture.md](./architecture.md)

## Účel

Offline přepis pohovorů pro HR. Audio zůstává na zařízení; volitelný souhrn **přepisu** probíhá v uuAiChat.

## Kontext

```
[Audio] → [Electron app] → [Validace přípony + volitelný probe]
     → [Detekce HW + JSON profil]
     → [Runtime pack + model + ffmpeg z interního GitHubu]
     → [whisper.cpp] → [TXT vedle vstupního audia]
     → (při selhání) [ffmpeg → WAV v cache] → [whisper] → [TXT vedle původní nahrávky]
     → [Uživatel vloží do uuAiChat s prompt packem]
```

## Kontejnery

- **Desktop** (`apps/desktop`): UI, schránka, dialogy.
- **Core** (`packages/core`): detekce HW, match profilů, orchestrace.
- **STT** (`packages/stt`): pluggable `SttBackend`; default `WhisperCppBackend`.
- **Artifacts** (`packages/artifacts`): download/import/ověření packů a modelů.

## Bezpečnostní hranice

- STT: pouze lokálně.
- Síť: jen schválený registry (interní GitHub) nebo offline import.
- uuAiChat: pouze text přepisu (schváleno).

## Rozšiřitelnost

Nová akcelerace / engine = nový runtime pack + záznam v registry + volitelně nový `SttBackend`. UX beze změny.

_Status: doplněn audio pipeline včetně převodu._

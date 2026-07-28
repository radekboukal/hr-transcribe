# Bezpečnost a soukromí — HR Transcribe

> EN: [security-privacy.md](./security-privacy.md)

## Povoleno

- Lokální offline STT (whisper.cpp na zařízení).
- Odeslání **textu přepisu** do uuAiChat pro souhrn (schváleno).
- Stažení runtime packů/modelů z interního GitHubu nebo offline import.

## Zakázáno

- Veřejný cloud STT (OpenAI Whisper API, Otter, Fireflies, …).
- Nahrávání surového audia pohovoru do uuAiChat nebo jiných chatů.
- Zapnutí `publicFallbackEnabled` bez security review.

## Lokální data

Přepisy a modely jsou v `userData` aplikace. Mazání dle HR retenční politiky.

_Status: skeleton._

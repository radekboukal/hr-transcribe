# Bezpečnost a soukromí — Přepisovač

> EN: [security-privacy.md](./security-privacy.md)

## Povoleno

- Lokální offline STT (whisper.cpp na zařízení).
- Odeslání **textu přepisu** do AI chatu pro souhrn, pokud si ho uživatel vyžádá.
- Stažení runtime packů/modelů z GitHub Releases nebo offline import.

## Zakázáno

- Veřejný cloud STT (OpenAI Whisper API, Otter, Fireflies, …).
- Nahrávání surového audia do AI chatů nebo jiných online služeb.
- Zapnutí `publicFallbackEnabled` bez security review.

## Lokální data

Přepisy a modely jsou v `userData` aplikace. Mazání je na uživateli — přepisy mohou obsahovat citlivá data.

_Status: skeleton._

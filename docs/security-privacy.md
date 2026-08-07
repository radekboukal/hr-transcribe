# Security & privacy — Přepisovač

> CS: [security-privacy.cs.md](./security-privacy.cs.md)

## Allowed

- Local offline STT (whisper.cpp on device).
- Sending **transcript text** to an AI chat for summarization, if the user chooses to.
- Downloading runtime packs/models from GitHub Releases or offline import.

## Forbidden

- Public cloud STT (OpenAI Whisper API, Otter, Fireflies, etc.).
- Uploading raw audio to AI chats or other online services.
- Enabling `publicFallbackEnabled` without security review.

## Local data

Transcripts and models live under the app `userData` directory. Deleting them is up to the user — transcripts may contain sensitive data.

_Status: skeleton._

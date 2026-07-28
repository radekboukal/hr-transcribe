# Security & privacy — HR Transcribe

> CS: [security-privacy.cs.md](./security-privacy.cs.md)

## Allowed

- Local offline STT (whisper.cpp on device).
- Sending **transcript text** to uuAiChat for summarization (approved).
- Downloading runtime packs/models from internal GitHub or offline import.

## Forbidden

- Public cloud STT (OpenAI Whisper API, Otter, Fireflies, etc.).
- Uploading raw interview audio to uuAiChat or other chats.
- Enabling `publicFallbackEnabled` without security review.

## Local data

Transcripts and models live under the app `userData` directory. Follow HR retention policy for deleting local files.

_Status: skeleton._

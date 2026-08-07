import type { LanguageCode } from "../types.js";

/**
 * Prompt for fully local summarization. Kept separate from the uuAiChat prompt pack in
 * `prompts/` because a 7B local model needs tighter, more explicit instructions than a
 * frontier model does.
 */

/** Transcript budget before chunking; roughly 8k tokens of Czech at a 4k context reserve. */
export const MAX_LOCAL_SUMMARY_TRANSCRIPT_CHARS = 24_000;

const INSTRUCTIONS_CS = `Jsi asistent pro zpracování přepisů. Dostaneš přepis nahrávky.
Napiš strukturované shrnutí v češtině podle této osnovy:

## Shrnutí
Tři až pět vět o tom, o čem nahrávka byla.

## Hlavní body
Odrážky s tím, co v nahrávce zaznělo jako podstatné.

## Rozhodnutí a úkoly
Odrážky — na čem se mluvčí shodli, kdo co má udělat a do kdy.

## Otevřené otázky
Co zůstalo nedořešené nebo nejasné.

Pravidla:
- Vycházej výhradně z přepisu. Nic si nedomýšlej.
- Když informace v přepisu není, napiš „neuvedeno".
- Nehodnoť mluvčí, jen shrnuj, co zaznělo.
- Odpověz pouze shrnutím, bez úvodní a závěrečné věty.`;

const INSTRUCTIONS_EN = `You are a transcript processing assistant. You will receive a transcript of a recording.
Write a structured summary in English using this outline:

## Summary
Three to five sentences about what the recording was about.

## Key points
Bullet points of what was said that matters.

## Decisions and action items
Bullet points — what the speakers agreed on, who does what and by when.

## Open questions
What stayed unresolved or unclear.

Rules:
- Use only the transcript. Do not invent anything.
- Write "not stated" when the transcript does not contain the information.
- Do not evaluate the speakers, only summarise what was said.
- Reply with the summary only, no preamble or closing remarks.`;

export function localSummaryInstructions(language: LanguageCode): string {
  return language === "en" ? INSTRUCTIONS_EN : INSTRUCTIONS_CS;
}

export interface BuildLocalSummaryPromptInput {
  transcript: string;
  language: LanguageCode;
  /** Optional context from the UI (speaker names, topic). */
  templateSection?: string;
  maxTranscriptChars?: number;
}

export interface LocalSummaryPrompt {
  text: string;
  truncated: boolean;
}

/**
 * Chat-templated prompt for `llama-cli`. The model's own chat template is applied by
 * llama.cpp via `--jinja`, so plain role markers are enough here.
 */
export function buildLocalSummaryPrompt(
  input: BuildLocalSummaryPromptInput
): LocalSummaryPrompt {
  const limit = input.maxTranscriptChars ?? MAX_LOCAL_SUMMARY_TRANSCRIPT_CHARS;
  const transcript = input.transcript.trim();
  const truncated = transcript.length > limit;
  const body = truncated ? `${transcript.slice(0, limit).trimEnd()}\n[…]` : transcript;

  const context = input.templateSection?.trim();
  const contextBlock = context ? `\n\nKontext od uživatele:\n${context}` : "";

  return {
    text: `${localSummaryInstructions(input.language)}${contextBlock}\n\nPřepis nahrávky:\n"""\n${body}\n"""`,
    truncated,
  };
}

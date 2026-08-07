import type { LanguageCode } from "../types.js";

/**
 * Prompt for fully local summarization. Kept separate from the uuAiChat prompt pack in
 * `prompts/` because a 7B local model needs tighter, more explicit instructions than a
 * frontier model does.
 */

/** Transcript budget before chunking; roughly 8k tokens of Czech at a 4k context reserve. */
export const MAX_LOCAL_SUMMARY_TRANSCRIPT_CHARS = 24_000;

const INSTRUCTIONS_CS = `Jsi asistent personalisty. Dostaneš přepis pracovního pohovoru.
Napiš strukturované shrnutí v češtině podle této osnovy:

## Shrnutí
Tři až pět vět o průběhu pohovoru.

## Zkušenosti a dovednosti
Odrážky s tím, co uchazeč doložil.

## Motivace a očekávání
Odrážky — důvody změny, očekávaná mzda, termín nástupu, forma práce.

## Otevřené otázky
Co v pohovoru nezaznělo nebo zůstalo nejasné.

Pravidla:
- Vycházej výhradně z přepisu. Nic si nedomýšlej.
- Když informace v přepisu není, napiš „neuvedeno".
- Nehodnoť uchazeče, jen shrnuj, co zaznělo.
- Odpověz pouze shrnutím, bez úvodní a závěrečné věty.`;

const INSTRUCTIONS_EN = `You are a recruiting assistant. You will receive a job interview transcript.
Write a structured summary in English using this outline:

## Summary
Three to five sentences about how the interview went.

## Experience and skills
Bullet points of what the candidate demonstrated.

## Motivation and expectations
Bullet points — reasons for changing jobs, expected salary, start date, work arrangement.

## Open questions
What was not covered or stayed unclear.

Rules:
- Use only the transcript. Do not invent anything.
- Write "not stated" when the transcript does not contain the information.
- Do not evaluate the candidate, only summarise what was said.
- Reply with the summary only, no preamble or closing remarks.`;

export function localSummaryInstructions(language: LanguageCode): string {
  return language === "en" ? INSTRUCTIONS_EN : INSTRUCTIONS_CS;
}

export interface BuildLocalSummaryPromptInput {
  transcript: string;
  language: LanguageCode;
  /** Optional context from the UI (candidate name, role). */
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
  const contextBlock = context ? `\n\nKontext od personalisty:\n${context}` : "";

  return {
    text: `${localSummaryInstructions(input.language)}${contextBlock}\n\nPřepis pohovoru:\n"""\n${body}\n"""`,
    truncated,
  };
}

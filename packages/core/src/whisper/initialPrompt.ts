import type { LanguageCode } from "../types.js";

/**
 * whisper.cpp accepts an initial prompt (`--prompt`) capped at n_text_ctx/2 tokens.
 * Czech tokenizes densely, so the character budget below stays well under that limit.
 */
export const MAX_WHISPER_PROMPT_CHARS = 600;

export const DEFAULT_WHISPER_PROMPT_CS =
  "Přepis pracovního pohovoru v češtině. Mluví personalista a uchazeč. " +
  "Piš s diakritikou, interpunkcí a velkými písmeny na začátku vět. " +
  "Časté výrazy: pohovor, uchazeč, personalista, životopis, reference, zkušební doba, " +
  "výpovědní lhůta, mzda, benefity, home office, seniorita, onboarding, nástup.";

export const DEFAULT_WHISPER_PROMPT_EN =
  "Transcript of a job interview in English. A recruiter and a candidate are speaking. " +
  "Use correct punctuation and capitalisation. " +
  "Common terms: interview, candidate, recruiter, resume, references, probation period, " +
  "notice period, salary, benefits, remote work, seniority, onboarding, start date.";

export function defaultWhisperPrompt(language: LanguageCode): string {
  return language === "en" ? DEFAULT_WHISPER_PROMPT_EN : DEFAULT_WHISPER_PROMPT_CS;
}

/** Split user input on newlines, commas and semicolons; trim, drop blanks, dedupe. */
export function normalizeVocabularyTerms(raw: string | undefined | null): string[] {
  if (!raw?.trim()) return [];
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const part of raw.split(/[\n\r,;]+/)) {
    const term = part.trim().replace(/\s+/g, " ");
    if (!term) continue;
    const key = term.toLocaleLowerCase("cs");
    if (seen.has(key)) continue;
    seen.add(key);
    terms.push(term);
  }
  return terms;
}

/** Drop whole terms from the end until the joined list fits the budget. */
function fitTerms(terms: string[], budget: number): string[] {
  if (budget <= 0) return [];
  const kept: string[] = [];
  let length = 0;
  for (const term of terms) {
    const added = kept.length === 0 ? term.length : term.length + 2;
    if (length + added > budget) break;
    kept.push(term);
    length += added;
  }
  return kept;
}

export interface BuildWhisperInitialPromptInput {
  language: LanguageCode;
  /** Free-form names and terminology from settings (candidate names, roles, products). */
  vocabulary?: string | null;
  /** Replaces the built-in domain prompt when provided. */
  basePromptOverride?: string | null;
}

/**
 * Domain prompt plus the user vocabulary, truncated to {@link MAX_WHISPER_PROMPT_CHARS}.
 * Vocabulary is kept even when it means shortening the base prompt — proper names are
 * what whisper gets wrong most often.
 */
export function buildWhisperInitialPrompt(
  input: BuildWhisperInitialPromptInput
): string {
  const base = (input.basePromptOverride?.trim() || defaultWhisperPrompt(input.language)).trim();
  const terms = normalizeVocabularyTerms(input.vocabulary);

  if (terms.length === 0) {
    return base.slice(0, MAX_WHISPER_PROMPT_CHARS).trim();
  }

  const joinedTerms = terms.join(", ");
  const separator = " ";
  if (base.length + separator.length + joinedTerms.length <= MAX_WHISPER_PROMPT_CHARS) {
    return `${base}${separator}${joinedTerms}`;
  }

  // Reserve at least half the budget for vocabulary before trimming the base prompt.
  const vocabularyBudget = Math.max(
    Math.floor(MAX_WHISPER_PROMPT_CHARS / 2),
    MAX_WHISPER_PROMPT_CHARS - base.length - separator.length
  );
  const keptTerms = fitTerms(terms, vocabularyBudget);
  const keptVocabulary = keptTerms.join(", ");

  if (keptVocabulary.length === 0) {
    return base.slice(0, MAX_WHISPER_PROMPT_CHARS).trim();
  }

  const baseBudget = MAX_WHISPER_PROMPT_CHARS - keptVocabulary.length - separator.length;
  const trimmedBase = baseBudget > 0 ? base.slice(0, baseBudget).trim() : "";
  return trimmedBase ? `${trimmedBase}${separator}${keptVocabulary}` : keptVocabulary;
}

export function whisperInitialPromptArgs(prompt: string): string[] {
  const trimmed = prompt.trim();
  return trimmed ? ["--prompt", trimmed] : [];
}

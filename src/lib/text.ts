// Text helpers. countWords must stay in sync with public.count_words() in SQL.

/** Split raw text (pasted or converted from .docx) into clean paragraphs. */
export function paragraphize(raw: string): string[] {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/ /g, " ")
    .split(/\n+/)
    .map((p) => p.replace(/[ \t]+/g, " ").trim())
    .filter((p) => p.length > 0);
}

export function countWords(text: string): number {
  const t = text.trim();
  return t === "" ? 0 : t.split(/\s+/).length;
}

export function countWordsInParagraphs(paragraphs: string[]): number {
  return paragraphs.reduce((sum, p) => sum + countWords(p), 0);
}

/** Hebrew prose reads a little slower than English; 180 wpm is a fair average. */
export const WORDS_PER_MINUTE = 180;

export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export type WordLimitState = "too_short" | "ok" | "too_long";

export function wordLimitState(words: number, min: number, max: number): WordLimitState {
  if (words < min) return "too_short";
  if (words > max) return "too_long";
  return "ok";
}

import type { Word } from '@/types/word';

/**
 * The story markup: target words are wrapped in **double asterisks**. That is
 * the whole grammar — no nesting, no escapes. An unclosed `**` is left as
 * literal text rather than swallowing the rest of the paragraph.
 */
const MARKER = /\*\*(.+?)\*\*/g;

export type Segment = { kind: 'text'; text: string } | { kind: 'target'; text: string };

export function parseMarkup(input: string): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;

  for (const match of input.matchAll(MARKER)) {
    const start = match.index ?? 0;
    const inner = match[1] ?? '';

    if (start > cursor) {
      segments.push({ kind: 'text', text: input.slice(cursor, start) });
    }
    segments.push({ kind: 'target', text: inner });
    cursor = start + match[0].length;
  }

  if (cursor < input.length) {
    segments.push({ kind: 'text', text: input.slice(cursor) });
  }

  return segments;
}

/** Plain text for text-to-speech, which would otherwise read the asterisks aloud on some voices. */
export function stripMarkup(input: string): string {
  return input.replace(MARKER, '$1');
}

/** Letters only, lower case: "Journey's" → "journeys". */
function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z]/g, '');
}

/**
 * A crude stem that is good enough for matching inflected forms against a
 * known, short list of headwords: achieve → achiev (achieved, achieving),
 * study → stud (studied), journey → journe (journeys).
 */
function stem(headword: string): string {
  return headword.length > 4 && /[ey]$/.test(headword) ? headword.slice(0, -1) : headword;
}

/**
 * Maps a highlighted surface form in a story back to the word it stands for.
 *
 * A generator — especially a language model — writes "**achieved**" as often
 * as "**achieve**", so an exact comparison is not enough. Candidates are only
 * the story's own target words (5–8 of them), which is what makes a prefix
 * match safe: there is no realistic collision inside a list that short.
 * Longer stems are tried first so the more specific word wins.
 */
export function matchTargetWord(surface: string, candidates: readonly Word[]): Word | undefined {
  const needle = normalize(surface);
  if (needle.length === 0) {
    return undefined;
  }

  const exact = candidates.find((w) => normalize(w.word) === needle);
  if (exact) {
    return exact;
  }

  return [...candidates]
    .map((w) => ({ word: w, stem: stem(normalize(w.word)) }))
    .filter((c) => c.stem.length >= 3 && needle.startsWith(c.stem))
    .sort((a, b) => b.stem.length - a.stem.length)[0]?.word;
}

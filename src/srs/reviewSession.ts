import { formatDue } from '@/lib/format';
import { drillLength, schedule } from '@/srs/scheduler';
import type { Grade, SrsState } from '@/types/srs';

/**
 * The review session's own rules (plan §6, screen 8), apart from the screen:
 * which words make the sitting, what each of the four grades would do, and
 * what the summary counts. Pure, so tests/reviewSession.test.ts covers it.
 */

export const GRADES: readonly Grade[] = [0, 1, 2, 3];

/** Again / Hard / Good / Easy, in the learner's words. */
export const GRADE_LABELS: Record<Grade, string> = {
  0: 'Bilmiyorum',
  1: 'Zor',
  2: 'Biliyorum',
  3: 'Çok kolay',
};

/**
 * The `ids` route param as the router hands it over — "a,b,c", the same key
 * repeated, or nothing — as a clean list: trimmed, no blanks, no repeats,
 * first occurrence first.
 */
export function parseIdsParam(raw: string | readonly string[] | undefined): string[] {
  const parts = (typeof raw === 'string' ? [raw] : (raw ?? [])).flatMap((part) => part.split(','));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const id = part.trim();
    if (id.length > 0 && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/**
 * The sitting: the words the caller asked for (a story's words, a selection
 * of saved words), or else whatever is due. Ids the corpus no longer has are
 * dropped rather than shown as blank cards.
 */
export function reviewQueue(input: {
  requested: readonly string[];
  due: readonly string[];
  exists: (wordId: string) => boolean;
}): string[] {
  const source = input.requested.length > 0 ? input.requested : input.due;
  return source.filter(input.exists);
}

/**
 * The grade each word got in this sitting, in the order answered. A sitting
 * asks each word once, and an undo puts the tally back with the card, so the
 * first grade recorded for a word is its only one.
 */
export type ReviewTally = readonly { wordId: string; grade: Grade }[];

export const EMPTY_TALLY: ReviewTally = [];

export function recordGrade(tally: ReviewTally, wordId: string, grade: Grade): ReviewTally {
  return tally.some((entry) => entry.wordId === wordId) ? tally : [...tally, { wordId, grade }];
}

export function summarize(tally: ReviewTally): { retained: string[]; forgotten: string[] } {
  return {
    retained: tally.filter((e) => e.grade > 0).map((e) => e.wordId),
    forgotten: tally.filter((e) => e.grade === 0).map((e) => e.wordId),
  };
}

/**
 * What an answer does next: either it starts a drill, which lasts `days`,
 * or the word is simply due again at `label` ("yarın", "4 gün sonra").
 */
export type NextReview = { kind: 'drill'; days: number } | { kind: 'due'; label: string };

export function describeNext(before: SrsState, grade: Grade, after: SrsState, now: number): NextReview {
  const startsDrill = after.drill !== null && (grade === 0 || (grade === 1 && before.drill === null));
  if (startsDrill && after.drill !== null) {
    return { kind: 'drill', days: drillLength(after.drill) };
  }
  return { kind: 'due', label: formatDue(after.dueAt, now) };
}

/**
 * When the word would come back after `grade`, for the line under each
 * button: "yarın", "4 gün sonra", "3 hafta sonra". The jitter is pinned to
 * its middle, so the label is what the ladder says, not a dice roll.
 *
 * A grade that starts a drill says how long the drill lasts instead —
 * "10 gün boyunca" — since that, not tomorrow, is what the button decides.
 */
export function intervalPreview(state: SrsState, grade: Grade, now: number): string {
  const next = describeNext(state, grade, schedule(state, grade, now, () => 0.5), now);
  return next.kind === 'drill' ? `${next.days} gün boyunca` : next.label;
}

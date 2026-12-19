import type { CefrLevel } from '@/types/word';

/**
 * Queue assembly — the other half of the algorithm (plan §10). Scheduling
 * decides *when* a word is due; this decides what the learner actually sees
 * in one sitting.
 *
 *   1. due reviews, oldest first, capped at REVIEW_CAP — never a 200-card wall
 *   2. new words up to what's left of today's goal, nearest level first
 *   3. interleaved three reviews to one new word: reviews protect what is
 *      already invested, new words are the reward
 *
 * Pure: the caller reads the database and passes ids in.
 */

export const REVIEW_CAP = 40;

/** A word missed in a session comes back this many cards later. */
export const REQUEUE_GAP = 4;

/** At most this many repeats of one word in one session; past that it waits for its due date. */
export const MAX_REPEATS = 2;

const LEVELS: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/**
 * New-word preference for a learner at `level`: their own level, then one
 * below (likely known, quick wins), then one above, then outward. A1 and C1
 * learners still get the whole corpus, just in a sensible order.
 */
export function levelPreference(level: CefrLevel): CefrLevel[] {
  const at = LEVELS.indexOf(level);
  return [...LEVELS].sort((a, b) => {
    const da = LEVELS.indexOf(a) - at;
    const db = LEVELS.indexOf(b) - at;
    // Distance first; at equal distance, the easier level wins.
    return Math.abs(da) - Math.abs(db) || da - db;
  });
}

/**
 * Unseen words in the order they should be introduced. `words` arrives in
 * corpus order (the curated frequency order within each level), which is
 * kept within a level.
 */
export function orderNewWords(
  words: readonly { id: string; level: CefrLevel }[],
  level: CefrLevel,
  seen: ReadonlySet<string>,
): string[] {
  const rank = new Map(levelPreference(level).map((l, i) => [l, i]));
  return words
    .map((w, i) => ({ w, i }))
    .filter(({ w }) => !seen.has(w.id))
    .sort((a, b) => (rank.get(a.w.level) ?? 99) - (rank.get(b.w.level) ?? 99) || a.i - b.i)
    .map(({ w }) => w.id);
}

export function buildQueue({
  due,
  fresh,
  newQuota,
  reviewCap = REVIEW_CAP,
}: {
  /** Ids of words due by the end of today, earliest due first. */
  due: readonly string[];
  /** Ids of unseen words, in introduction order. */
  fresh: readonly string[];
  /** How many new words today still has room for. */
  newQuota: number;
  reviewCap?: number;
}): string[] {
  const reviews = due.slice(0, Math.max(0, reviewCap));
  const reviewSet = new Set(reviews);
  const news = fresh.filter((id) => !reviewSet.has(id)).slice(0, Math.max(0, newQuota));

  const out: string[] = [];
  let r = 0;
  let n = 0;
  while (r < reviews.length || n < news.length) {
    for (let i = 0; i < 3 && r < reviews.length; i++) {
      out.push(reviews[r++]!);
    }
    if (n < news.length) {
      out.push(news[n++]!);
    }
  }
  return out;
}

/**
 * Where a just-missed word goes back into the remaining queue: REQUEUE_GAP
 * cards later, or at the end if fewer remain. `remaining` excludes the word.
 */
export function requeueIndex(remainingLength: number): number {
  return Math.min(REQUEUE_GAP, remainingLength);
}

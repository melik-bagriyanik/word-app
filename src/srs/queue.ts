import type { CefrLevel } from '@/types/word';

/**
 * Queue assembly — the other half of the algorithm (plan §10). Scheduling
 * decides *when* a word is due; this decides what the learner actually sees
 * in one sitting.
 *
 *   - the deck: new words only, up to what's left of today's goal, nearest
 *     level first. A word answered there, known or not, does not come back to
 *     the deck
 *   - the review screen: due words, oldest first, capped at REVIEW_CAP —
 *     never a 200-card wall. Each word is asked once; a missed one is asked
 *     again on the days of its drill (src/srs/scheduler.ts)
 *
 * Pure: the caller reads the database and passes ids in.
 */

export const REVIEW_CAP = 40;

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

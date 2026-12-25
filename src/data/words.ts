import type { CategorySlug } from '@/constants/categories';
import { corpus } from '@/data/corpus';
import { mockWords } from '@/data/mockWords';
import { foldLemma } from '@/lib/locale';
import type { CefrLevel, Word } from '@/types/word';

/**
 * Read access to the word corpus. Screens go through these functions, never
 * through `mockWords` or `corpus` directly.
 *
 * The corpus is bundled with the app (plan §5: the deck works before the
 * first network request ever completes), so every lookup here is a
 * synchronous in-memory read.
 */

export const LEVEL_ORDER: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/**
 * The hand-checked words plus the generated corpus (scripts/pipeline). A
 * hand-checked word wins over a generated one with the same id. Ordered
 * easiest level first; within a level, the source order is kept — that is
 * the curated introduction order.
 */
const allWords: readonly Word[] = (() => {
  const handChecked = new Set(mockWords.map((w) => w.id));
  const merged = [...mockWords, ...corpus.filter((w) => !handChecked.has(w.id))];
  return merged
    .map((w, i) => ({ w, i }))
    .sort((a, b) => LEVEL_ORDER.indexOf(a.w.level) - LEVEL_ORDER.indexOf(b.w.level) || a.i - b.i)
    .map(({ w }) => w);
})();

const byId = new Map(allWords.map((w) => [w.id, w]));
const byLemma = new Map(allWords.map((w) => [foldLemma(w.word), w]));

export function getAllWords(): readonly Word[] {
  return allWords;
}

/**
 * The learner's own words, from the notebook in SQLite. src/db keeps this in
 * step: it registers them when the database opens and after every notebook
 * change, so a lookup stays a synchronous read like the corpus's.
 */
let notebookById = new Map<string, Word>();

export function setNotebookWords(words: readonly Word[]): void {
  notebookById = new Map(words.map((w) => [w.id, w]));
}

export function isNotebookWord(word: Word): boolean {
  return word.source === 'notebook';
}

/** A corpus word, or one from the learner's notebook. */
export function getWordById(id: string): Word | undefined {
  return byId.get(id) ?? notebookById.get(id);
}

/** Preserves the order of `ids` and silently drops ids that no longer exist. */
export function getWordsByIds(ids: readonly string[]): Word[] {
  return ids.map((id) => getWordById(id)).filter((w): w is Word => w !== undefined);
}

/** A synonym or antonym chip leads to that word's card, when the corpus has it. */
export function findWordByLemma(lemma: string): Word | undefined {
  return byLemma.get(foldLemma(lemma));
}

export function getWordsByCategory(slug: CategorySlug): Word[] {
  return allWords.filter((w) => w.categories?.includes(slug));
}

export function countByLevel(): Record<CefrLevel, number> {
  const counts: Record<CefrLevel, number> = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 };
  for (const w of allWords) {
    counts[w.level] += 1;
  }
  return counts;
}

export function countByCategory(): Map<CategorySlug, number> {
  const counts = new Map<CategorySlug, number>();
  for (const w of allWords) {
    for (const slug of w.categories ?? []) {
      counts.set(slug, (counts.get(slug) ?? 0) + 1);
    }
  }
  return counts;
}

/**
 * The ten placement words (plan §6, screen 2): an even climb through the
 * levels the corpus covers, taken from the start of each level, which is
 * where its most useful words are.
 */
export function placementWords(): Word[] {
  const plan: [CefrLevel, number][] = [
    ['A2', 3],
    ['B1', 4],
    ['B2', 3],
  ];
  const picked: Word[] = [];
  for (const [level, n] of plan) {
    picked.push(...allWords.filter((w) => w.level === level).slice(0, n));
  }
  return picked;
}

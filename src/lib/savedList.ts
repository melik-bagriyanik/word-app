import { CATEGORY_SLUGS, type CategorySlug } from '@/constants/categories';
import { compareTr } from '@/lib/locale';
import type { WordStatus } from '@/types/srs';
import type { CefrLevel, Word } from '@/types/word';

/**
 * Filtering and ordering for the saved words list (plan §6, screen 7). Pure,
 * so the screen stays a thin view and the rules are unit-tested.
 */

export type SavedSort = 'date' | 'az';

export type SavedEntry = {
  word: Word;
  /** When it was saved; the list's default order, newest first. */
  savedAt: number;
  status: WordStatus;
  dueAt: number | null;
};

export type SavedFilter = {
  level: CefrLevel | null;
  category: CategorySlug | null;
  sort: SavedSort;
};

export const NO_FILTER: SavedFilter = { level: null, category: null, sort: 'date' };

/** Most words a single story can be written around; the generator's limit too. */
export const STORY_MAX_WORDS = 8;
/** Fewest words a story needs. */
export const STORY_MIN_WORDS = 3;

export function arrangeSaved(entries: readonly SavedEntry[], filter: SavedFilter): SavedEntry[] {
  const kept = entries.filter(
    (e) =>
      (filter.level === null || e.word.level === filter.level) &&
      (filter.category === null || (e.word.categories ?? []).includes(filter.category)),
  );
  return kept.sort((a, b) =>
    filter.sort === 'az'
      ? compareTr(a.word.word, b.word.word)
      : b.savedAt - a.savedAt || compareTr(a.word.word, b.word.word),
  );
}

/** The filter chips worth showing: only levels and categories the saved words actually have. */
export function savedFacets(
  entries: readonly SavedEntry[],
  levelOrder: readonly CefrLevel[],
): { levels: CefrLevel[]; categories: CategorySlug[] } {
  const levels = new Set<CefrLevel>();
  const categories = new Set<CategorySlug>();
  for (const e of entries) {
    levels.add(e.word.level);
    for (const slug of e.word.categories ?? []) {
      categories.add(slug);
    }
  }
  return {
    levels: levelOrder.filter((l) => levels.has(l)),
    categories: CATEGORY_SLUGS.filter((s) => categories.has(s)),
  };
}

export function isFiltered(filter: SavedFilter): boolean {
  return filter.level !== null || filter.category !== null;
}

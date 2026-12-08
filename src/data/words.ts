import { mockWords } from '@/data/mockWords';
import type { Word } from '@/types/word';

/**
 * Read access to the word corpus. Screens go through these functions, never
 * through `mockWords` directly, so swapping the source for the bundled SQLite
 * corpus later touches this file alone.
 */

const byId = new Map(mockWords.map((w) => [w.id, w]));

export function getAllWords(): readonly Word[] {
  return mockWords;
}

export function getWordById(id: string): Word | undefined {
  return byId.get(id);
}

/** Preserves the order of `ids` and silently drops ids that no longer exist. */
export function getWordsByIds(ids: readonly string[]): Word[] {
  return ids.map((id) => byId.get(id)).filter((w): w is Word => w !== undefined);
}

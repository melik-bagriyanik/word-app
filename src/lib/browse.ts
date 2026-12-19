import { getCategory, type Category } from '@/constants/categories';
import type { CefrLevel } from '@/types/word';

/**
 * One list screen serves both ways of browsing (plan §11): a topical
 * category ("food") or a CEFR level ("level-b1"). The slug says which.
 */
export type BrowseTarget = { kind: 'category'; category: Category } | { kind: 'level'; level: CefrLevel };

const LEVEL_SLUG = /^level-(a1|a2|b1|b2|c1|c2)$/;

export function levelSlug(level: CefrLevel): string {
  return `level-${level.toLowerCase()}`;
}

/** Null for a slug that names neither: an old link, a typo. */
export function resolveBrowseSlug(slug: string | undefined): BrowseTarget | null {
  if (!slug) {
    return null;
  }
  const level = LEVEL_SLUG.exec(slug);
  if (level) {
    return { kind: 'level', level: level[1]!.toUpperCase() as CefrLevel };
  }
  const category = getCategory(slug);
  return category ? { kind: 'category', category } : null;
}

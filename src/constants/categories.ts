/**
 * The twelve browsing categories (plan §4, §11). A word can sit in several.
 *
 * Topical rather than exam lists: an "IELTS" or "TOEFL" shelf is only honest
 * when it is built from those exams' published word lists, which the corpus
 * doesn't use yet. Topics can be assigned word by word with confidence.
 *
 * Slugs are stable identifiers stored in the corpus; names are Turkish UI.
 */
export const CATEGORIES = [
  { slug: 'daily-life', nameTr: 'Günlük hayat', icon: 'Sun' },
  { slug: 'home', nameTr: 'Ev', icon: 'House' },
  { slug: 'food', nameTr: 'Yemek', icon: 'UtensilsCrossed' },
  { slug: 'travel', nameTr: 'Seyahat', icon: 'Plane' },
  { slug: 'nature', nameTr: 'Doğa', icon: 'Leaf' },
  { slug: 'work', nameTr: 'İş hayatı', icon: 'Briefcase' },
  { slug: 'money', nameTr: 'Para', icon: 'Wallet' },
  { slug: 'emotions', nameTr: 'Duygular', icon: 'Heart' },
  { slug: 'character', nameTr: 'Kişilik', icon: 'Smile' },
  { slug: 'relationships', nameTr: 'İlişkiler', icon: 'Users' },
  { slug: 'learning', nameTr: 'Eğitim', icon: 'GraduationCap' },
  { slug: 'culture', nameTr: 'Kültür ve sanat', icon: 'Palette' },
] as const;

export type CategorySlug = (typeof CATEGORIES)[number]['slug'];
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_SLUGS: readonly CategorySlug[] = CATEGORIES.map((c) => c.slug);

export function getCategory(slug: string): Category | undefined {
  return CATEGORIES.find((c) => c.slug === slug);
}

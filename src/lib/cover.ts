/**
 * The typographic cover (plan §9, tier C): for a word no photograph can show
 * honestly, a gradient picked deterministically from the word itself, so the
 * same word always gets the same cover on every device, with no asset.
 *
 * The pairs are muted and dark enough for white type, and sit in the same
 * green-biased family as the app's neutrals so a run of covers looks
 * designed, not random.
 */
const PAIRS: readonly (readonly [string, string])[] = [
  ['#1F3B33', '#3E7A64'],
  ['#2B2F4A', '#5A5F8F'],
  ['#3A2E2A', '#8A5A44'],
  ['#21363F', '#3F7186'],
  ['#36293A', '#7A5880'],
  ['#2D3524', '#647A44'],
  ['#3B2A2F', '#8C4F5C'],
  ['#25323A', '#56707E'],
  ['#3A3424', '#8A7440'],
  ['#1E3438', '#3C7C7A'],
];

/** FNV-1a: tiny, stable across platforms, well spread for short strings. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export type Cover = { from: string; to: string; angle: number };

export function coverFor(word: string): Cover {
  const hash = hashString(word);
  const pair = PAIRS[hash % PAIRS.length] ?? PAIRS[0]!;
  // One of four diagonal directions, from a different part of the hash.
  const angle = [35, 125, 215, 305][(hash >>> 8) % 4] ?? 35;
  return { from: pair[0], to: pair[1], angle };
}

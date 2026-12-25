/**
 * Design tokens — the single source of truth for colour, spacing and radius.
 *
 * Dark-first by intent: photographs sit better on a dark ground, and the card
 * is the visual centre of this app. The neutrals carry a slight green bias so
 * they sit in the same family as the accent.
 *
 * Step 1 defines colour, spacing and radius only. Typography tokens and the
 * font loading arrive in step 2 alongside the UI primitives.
 *
 * Answer colours: `know` (green) is "Biliyorum"; `learn` (orange) is
 * "Öğreneceğim" — a word to learn, not a failure, which is why it is not the
 * rose `unknown` that also marks errors. Both carry `accentInk` text, which
 * clears 4.5:1 on them in both schemes.
 */

export type ColorScheme = 'dark' | 'light';

export type ColorToken =
  | 'bg'
  | 'surface'
  | 'surface2'
  | 'line'
  | 'text'
  | 'text2'
  | 'text3'
  | 'accent'
  | 'accentInk'
  | 'know'
  | 'unknown'
  | 'learn'
  | 'streak';

export type Colors = Record<ColorToken, string>;

/**
 * Typed as Record rather than inferred with `as const`: inference would pin
 * every value to its own string literal, making the two schemes mutually
 * incompatible. This way TypeScript also enforces that both schemes define
 * exactly the same tokens.
 */
export const palette: Record<ColorScheme, Colors> = {
  dark: {
    bg: '#0B0D0C',
    surface: '#151815',
    surface2: '#1E221F',
    line: '#2A2F2B',
    text: '#F2F4F1',
    text2: '#A3ADA6',
    text3: '#6E7973',
    accent: '#5CE0AE',
    accentInk: '#04140E',
    know: '#4ADE80',
    unknown: '#FB7185',
    learn: '#FB923C',
    streak: '#F5B547',
  },
  light: {
    bg: '#FAFAF8',
    surface: '#FFFFFF',
    surface2: '#F0F1EE',
    line: '#E2E4DF',
    text: '#12150F',
    text2: '#59635C',
    text3: '#8A948D',
    accent: '#0E7A5F',
    accentInk: '#FFFFFF',
    know: '#15803D',
    unknown: '#BE123C',
    learn: '#C2410C',
    streak: '#B4740A',
  },
};

/**
 * How far along a word is, for the word tree and its bars (src/lib/wordTree.ts).
 * An ordinal ramp: one green, light→dark in the light scheme and dark→light in
 * the dark one, so "Öğrenildi" is always the strongest step. Checked with the
 * dataviz palette validator (`--ordinal`) against each scheme's `surface`:
 * monotone lightness, steps ≥ 0.06 apart, the faintest step ≥ 2:1 on the
 * surface (light 2.28:1, dark 5.43:1). Words not learning yet take `line`.
 */
export type MasteryStep = 'learning' | 'review' | 'learned';

export const masteryRamp: Record<ColorScheme, Record<MasteryStep, string>> = {
  dark: { learning: '#16A34A', review: '#22C55E', learned: '#4ADE80' },
  light: { learning: '#22C55E', review: '#16A34A', learned: '#15803D' },
};

/** 4pt grid, exposed as named steps only. Arbitrary values are a review error. */
export const spacing = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 24,
  6: 32,
  7: 48,
  8: 64,
} as const;

export const radius = {
  card: 28,
  sheet: 20,
  control: 14,
  thumb: 10,
  pill: 999,
} as const;

/** Screen gutter. Cards use their own inner padding of spacing[5]. */
export const screenPadding = 20;

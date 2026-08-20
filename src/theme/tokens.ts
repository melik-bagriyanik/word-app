/**
 * Design tokens — the single source of truth for colour, spacing and radius.
 *
 * Dark-first by intent: photographs sit better on a dark ground, and the card
 * is the visual centre of this app. The neutrals carry a slight green bias so
 * they sit in the same family as the accent.
 *
 * Step 1 defines colour, spacing and radius only. Typography tokens and the
 * font loading arrive in step 2 alongside the UI primitives.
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
    streak: '#B4740A',
  },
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

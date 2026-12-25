import type { TextStyle } from 'react-native';

import { family } from '@/theme/fonts';

/**
 * The type scale. Every piece of text in the app uses one of these variants —
 * ad-hoc fontSize values are a review error.
 *
 * Note on letterSpacing: React Native measures it in points, not em. The
 * design spec is in em, so the values here are pre-multiplied by the font size
 * (-0.02em at 44pt = -0.88).
 */
export const typography = {
  /** The headword on a vocabulary card. The hero of the whole app. */
  display: {
    fontFamily: family.display,
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -0.88,
  },
  /** The headword on the full detail screen. */
  displayLg: {
    fontFamily: family.display,
    fontSize: 56,
    lineHeight: 58,
    letterSpacing: -1.12,
  },
  /** Screen titles. */
  title: {
    fontFamily: family.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.42,
  },
  /** Section headings inside a screen. */
  heading: {
    fontFamily: family.semibold,
    fontSize: 19,
    lineHeight: 25,
    letterSpacing: -0.19,
  },
  /** Default running text, and the Turkish meaning on the card. */
  body: {
    fontFamily: family.body,
    fontSize: 17,
    lineHeight: 25,
  },
  /** Story paragraphs. Larger and looser than body: this is read for minutes, not scanned. */
  reading: {
    fontFamily: family.body,
    fontSize: 18,
    lineHeight: 30,
  },
  bodySm: {
    fontFamily: family.body,
    fontSize: 15,
    lineHeight: 22,
  },
  /** Example sentences. Italic marks them as quoted speech. */
  example: {
    fontFamily: family.bodyItalic,
    fontSize: 18,
    lineHeight: 27,
    fontStyle: 'italic',
  },
  /** Phonetic transcription. Always this variant — never the serif. */
  ipa: {
    fontFamily: family.ipa,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0.15,
  },
  /** CEFR level, part of speech, section eyebrows. */
  label: {
    fontFamily: family.medium,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.32,
    textTransform: 'uppercase',
  },
  /** Big numbers: streak, words learned. Tabular so digits don't jitter. */
  number: {
    fontFamily: family.semibold,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.32,
    fontVariant: ['tabular-nums'],
  },
  numberSm: {
    fontFamily: family.semibold,
    fontSize: 17,
    lineHeight: 22,
    fontVariant: ['tabular-nums'],
  },
  /**
   * The one figure a screen leads with (the word tree's count). The sans,
   * never the display serif, and proportional digits: tabular ones look
   * loose at this size.
   */
  hero: {
    fontFamily: family.semibold,
    fontSize: 56,
    lineHeight: 60,
    letterSpacing: -1.12,
  },
  button: {
    fontFamily: family.medium,
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: -0.1,
  },
  caption: {
    fontFamily: family.body,
    fontSize: 13,
    lineHeight: 18,
  },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof typography;

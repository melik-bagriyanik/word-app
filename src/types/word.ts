import type { CategorySlug } from '@/constants/categories';

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type PartOfSpeech = 'noun' | 'verb' | 'adjective' | 'adverb';

/** One more usage example, shown in the detail view. */
export type WordExample = { en: string; tr: string };

/** One vocabulary entry: everything a card and its detail view need to render. */
export type Word = {
  id: string;
  /** The headword, lower case as it appears in a dictionary. */
  word: string;
  /** IPA, slashes included: /əˈtʃiːv/. US pronunciation, to match the en-US voice. */
  phonetic: string;
  partOfSpeech: PartOfSpeech;
  level: CefrLevel;
  meaningTr: string;
  /**
   * The card photo. Absent for words no photo could show honestly: those get a
   * typographic cover drawn on device (plan §9, tier C).
   */
  imageUrl?: string;
  /** The photographer, shown on the card. Unsplash's API terms require it for its photos. */
  imageCredit?: { name: string; url: string };
  /** The example on the card. */
  example: string;
  exampleTr: string;
  /** A short learner-dictionary definition, in English. */
  definitionEn?: string;
  /** Further examples for the detail view; the card shows only `example`. */
  examples?: readonly WordExample[];
  synonyms?: readonly string[];
  antonyms?: readonly string[];
  /** "10 yaşındaymışım gibi anlat": a plain Turkish explanation, written ahead of time. */
  explainerTr?: string;
  categories?: readonly CategorySlug[];
  /**
   * A word the learner wrote into their notebook (src/db/notebook.ts) rather
   * than one from the corpus. It has no level, part of speech, photo or IPA:
   * `level` and `partOfSpeech` hold placeholders that are never shown, and
   * screens show "Defterim" instead.
   */
  source?: 'notebook';
  /** The notebook's note: where the learner met the word. */
  note?: string;
};

/** The two answers a card accepts. "unknown" puts the word into the story pool. */
export type WordAnswer = 'known' | 'unknown';

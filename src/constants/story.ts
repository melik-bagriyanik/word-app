import type { StoryLevel } from '@/types/story';
import type { PartOfSpeech } from '@/types/word';

export const STORY_LEVELS: readonly StoryLevel[] = ['A2', 'B1', 'B2'];

/** Fewer than this and a story turns into a vocabulary list with a plot glued on. */
export const MIN_STORY_WORDS = 5;

/**
 * More than this and the story becomes a word-dropping exercise. When the pool
 * is bigger, the most recently added words are used.
 */
export const MAX_STORY_WORDS = 8;

/** Part of speech as shown on the card. The chrome is Turkish; only the vocabulary is English. */
export const partOfSpeechTr: Record<PartOfSpeech, string> = {
  noun: 'isim',
  verb: 'fiil',
  adjective: 'sıfat',
  adverb: 'zarf',
};

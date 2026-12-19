import type { StoryLevel } from '@/types/story';
import type { PartOfSpeech } from '@/types/word';

export const STORY_LEVELS: readonly StoryLevel[] = ['A2', 'B1', 'B2'];

/** The plan's floor (screen 9), and what the generate-story function accepts (3–8). */
export const MIN_STORY_WORDS = 3;

/** More than this and the story becomes a word-dropping exercise; the picker stops here. */
export const MAX_STORY_WORDS = 8;

/** Part of speech as shown on the card. The chrome is Turkish; only the vocabulary is English. */
export const partOfSpeechTr: Record<PartOfSpeech, string> = {
  noun: 'isim',
  verb: 'fiil',
  adjective: 'sıfat',
  adverb: 'zarf',
};

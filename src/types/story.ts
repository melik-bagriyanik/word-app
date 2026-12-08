import type { CefrLevel } from '@/types/word';

/** Stories are offered at three levels only: below A2 there is too little grammar to tell one. */
export type StoryLevel = Extract<CefrLevel, 'A2' | 'B1' | 'B2'>;

/**
 * One paragraph in both languages. Target words are wrapped in `**double
 * asterisks**` in `en` only; `tr` is plain text.
 */
export type StoryParagraph = {
  en: string;
  tr: string;
};

/** What a generator returns: the text, before the app gives it an identity. */
export type StoryDraft = {
  title: string;
  titleTr: string;
  paragraphs: StoryParagraph[];
};

export type Story = StoryDraft & {
  id: string;
  level: StoryLevel;
  /** The words the story was built from, in the order they were sent. */
  wordIds: string[];
  createdAt: number;
  /** Which generator wrote it. Mock stories are kept so the reader works offline from day one. */
  source: 'mock' | 'remote';
};

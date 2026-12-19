import type { CefrLevel } from '@/types/word';

/** Stories are offered at three levels only: below A2 there is too little grammar to tell one. */
export type StoryLevel = Extract<CefrLevel, 'A2' | 'B1' | 'B2'>;

/** Reading time: short ≈ 1 minute, medium ≈ 3, long ≈ 5. */
export type StoryLength = 'short' | 'medium' | 'long';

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

/**
 * Why a sample story stands in for a written one:
 *   no-backend   this build has no server, so every story is a sample
 *   not-written  the model declined or its answer failed the checks; the
 *                learner's daily quota was not charged
 */
export type SampleReason = 'no-backend' | 'not-written';

export type Story = StoryDraft & {
  id: string;
  level: StoryLevel;
  /** The words the story was built from, in the order they were sent. */
  wordIds: string[];
  createdAt: number;
  /** Who wrote it: the model (`remote`) or the built-in sample writer (`mock`). */
  source: 'mock' | 'remote';
  length?: StoryLength;
  genre?: string | null;
  /** Mock stories only. Stories saved before this field existed have none. */
  sampleReason?: SampleReason;
  /** A remote story the server had already written for the same request: free. */
  cached?: boolean;
};

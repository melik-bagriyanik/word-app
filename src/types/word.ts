export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type PartOfSpeech = 'noun' | 'verb' | 'adjective' | 'adverb';

/** One vocabulary entry: everything a card needs to render. */
export type Word = {
  id: string;
  /** The headword, lower case as it appears in a dictionary. */
  word: string;
  /** IPA, slashes included: /əˈtʃiːv/. US pronunciation, to match the en-US voice. */
  phonetic: string;
  partOfSpeech: PartOfSpeech;
  level: CefrLevel;
  meaningTr: string;
  imageUrl: string;
  example: string;
  exampleTr: string;
};

/** The two answers a card accepts. "unknown" puts the word into the story pool. */
export type WordAnswer = 'known' | 'unknown';

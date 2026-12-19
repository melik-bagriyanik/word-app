/**
 * generate-story: everything that needs no runtime. Request validation, the
 * cache key, the prompt, output validation and cost.
 *
 * Import-free on purpose: the Edge Function (Deno) and the app's test suite
 * (Node) run this very file, so what the tests prove is what ships.
 */

/** Bump when the prompt changes enough that cached stories should not be reused. */
export const PROMPT_VERSION = 1;

export const CLAUDE_MODEL = 'claude-opus-5-5';

export const STORY_LEVELS = ['A2', 'B1', 'B2', 'C1'] as const;
export const STORY_LENGTHS = ['short', 'medium', 'long'] as const;
export const PARTS_OF_SPEECH = ['noun', 'verb', 'adjective', 'adverb'] as const;

export type StoryLevel = (typeof STORY_LEVELS)[number];
export type StoryLength = (typeof STORY_LENGTHS)[number];
export type PartOfSpeech = (typeof PARTS_OF_SPEECH)[number];

export type StoryWordInput = {
  id: string;
  word: string;
  partOfSpeech: PartOfSpeech;
  meaningTr: string;
};

export type StoryRequest = {
  level: StoryLevel;
  length: StoryLength;
  /** Trimmed, whitespace collapsed, as the learner typed it; null when not given. */
  genre: string | null;
  words: StoryWordInput[];
};

export type StoryParagraph = { en: string; tr: string };

export type StoryOutput = {
  title: string;
  titleTr: string;
  /** Target words are wrapped in **double asterisks** in `en`; `tr` is plain. */
  paragraphs: StoryParagraph[];
};

export const MIN_WORDS = 3;
export const MAX_WORDS = 8;
export const MAX_GENRE_LENGTH = 40;

// ─── Request ─────────────────────────────────────────────────────────────────

export type Validation<T> = { ok: true; value: T } | { ok: false; message: string };

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
/** An English headword: letters, with inner spaces, hyphens or apostrophes. */
const HEADWORD = /^[A-Za-z](?:[A-Za-z' -]*[A-Za-z])?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}

function squash(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function fail(message: string): { ok: false; message: string } {
  return { ok: false, message };
}

/**
 * Checks the body the app sends. Every string is bounded: they end up in a
 * prompt, and nothing here should let one request grow the bill.
 */
export function validateStoryRequest(body: unknown): Validation<StoryRequest> {
  if (!isRecord(body)) {
    return fail('The body must be a JSON object.');
  }
  const { level, length, genre, words } = body;

  if (!isOneOf(STORY_LEVELS, level)) {
    return fail(`level must be one of ${STORY_LEVELS.join(', ')}.`);
  }
  if (!isOneOf(STORY_LENGTHS, length)) {
    return fail(`length must be one of ${STORY_LENGTHS.join(', ')}.`);
  }

  let cleanGenre: string | null = null;
  if (genre !== undefined && genre !== null) {
    if (typeof genre !== 'string') {
      return fail('genre must be a string.');
    }
    const squashed = squash(genre);
    // Control characters are checked before squashing: a line break is
    // never part of a genre, so it can't sneak extra lines into the prompt.
    if (squashed.length > MAX_GENRE_LENGTH || CONTROL_CHARS.test(genre)) {
      return fail(`genre must be at most ${MAX_GENRE_LENGTH} characters of plain text.`);
    }
    cleanGenre = squashed === '' ? null : squashed;
  }

  if (!Array.isArray(words)) {
    return fail('words must be an array.');
  }
  if (words.length < MIN_WORDS || words.length > MAX_WORDS) {
    return fail(`words must hold ${MIN_WORDS}–${MAX_WORDS} items.`);
  }

  const seen = new Set<string>();
  const cleanWords: StoryWordInput[] = [];
  for (const [i, item] of words.entries()) {
    if (!isRecord(item)) {
      return fail(`words[${i}] must be an object.`);
    }
    // Raw values are checked for control characters before any cleanup, so a
    // line break can't be squashed into an innocent-looking space.
    const raw = (value: unknown) => (typeof value === 'string' && !CONTROL_CHARS.test(value) ? value : null);
    const rawId = raw(item.id);
    const rawWord = raw(item.word);
    const rawMeaning = raw(item.meaningTr);
    const id = rawId === null ? '' : rawId.trim();
    const word = rawWord === null ? '' : squash(rawWord);
    const meaningTr = rawMeaning === null ? '' : squash(rawMeaning);

    if (id === '' || id.length > 64) {
      return fail(`words[${i}].id is missing or invalid.`);
    }
    if (seen.has(id)) {
      return fail(`words[${i}].id repeats an earlier word.`);
    }
    if (word.length > 48 || !HEADWORD.test(word)) {
      return fail(`words[${i}].word must be an English headword.`);
    }
    if (!isOneOf(PARTS_OF_SPEECH, item.partOfSpeech)) {
      return fail(`words[${i}].partOfSpeech must be one of ${PARTS_OF_SPEECH.join(', ')}.`);
    }
    if (meaningTr === '' || meaningTr.length > 120) {
      return fail(`words[${i}].meaningTr must be 1–120 characters of plain text.`);
    }

    seen.add(id);
    cleanWords.push({ id, word, partOfSpeech: item.partOfSpeech, meaningTr });
  }

  return { ok: true, value: { level, length, genre: cleanGenre, words: cleanWords } };
}

/**
 * The text the cache key hashes. The same words in any order, and the same
 * genre in any case or spacing, give the same key, so a popular combination
 * is generated once for everyone. The prompt version is part of it, so a
 * prompt change starts a fresh cache instead of serving old stories.
 */
export function cacheKeyInput(request: StoryRequest): string {
  const words = [...request.words]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((w) => [w.id, w.word, w.partOfSpeech, w.meaningTr]);
  return JSON.stringify({
    v: PROMPT_VERSION,
    level: request.level,
    length: request.length,
    genre: request.genre === null ? null : request.genre.toLocaleLowerCase('en-US'),
    words,
  });
}

// ─── Prompt ──────────────────────────────────────────────────────────────────

export const LENGTH_SPECS: Record<
  StoryLength,
  { words: readonly [number, number]; paragraphs: readonly [number, number]; minutes: number; maxTokens: number }
> = {
  // max_tokens covers thinking (always on for this model) plus the story in
  // two languages; all three stay under the SDK's non-streaming limit.
  short: { words: [120, 160], paragraphs: [2, 3], minutes: 1, maxTokens: 8000 },
  medium: { words: [300, 380], paragraphs: [3, 5], minutes: 3, maxTokens: 12000 },
  long: { words: [550, 650], paragraphs: [5, 8], minutes: 5, maxTokens: 16000 },
};

export const LEVEL_SPECS: Record<StoryLevel, { maxSentenceWords: number; language: string }> = {
  A2: {
    maxSentenceWords: 12,
    language: 'present and past simple, present continuous and "going to"; very common everyday words',
  },
  B1: {
    maxSentenceWords: 16,
    language: 'everyday tenses including the present perfect and simple conditionals; common vocabulary',
  },
  B2: {
    maxSentenceWords: 22,
    language: 'the full range of everyday grammar, with some relative clauses and passives; varied but not rare vocabulary',
  },
  C1: {
    maxSentenceWords: 28,
    language: 'the natural, varied prose of a good modern novel; idiomatic phrasing is welcome',
  },
};

/**
 * Identical for every request, so it sits first and is cached; everything
 * that varies goes in the user message.
 */
export const SYSTEM_PROMPT = `You write short stories for Lexio, an app where Turkish speakers learn English vocabulary. A learner has been struggling with a handful of words, and your story brings those words back inside something worth reading. The story is the goal. The words are constraints you work within, not a list to illustrate.

A good Lexio story:
- Has a real arc: one main character who wants something, a specific setting (a night bus crossing the mountains, a bakery at five in the morning, never just "a city"), a turn, and an ending that lands.
- Uses every target word naturally, in the sense given, at least once. Inflected forms are fine (hesitate → hesitated). A target word appears at most twice.
- Never defines, explains or translates a target word inside the story, and never reads like a vocabulary exercise ("she used the word…", "which means…").
- Is written for the learner's CEFR level: every sentence stays within the word limit given for the level, and apart from the target words the vocabulary stays at or below that level.
- Suits a general audience: no real people or brands, and nothing violent, sexual, political or religious.

Format:
- title is a short English title; titleTr is the same title in natural Turkish.
- paragraphs holds the story in the number of paragraphs asked for. In each, en is the English text and tr is a fluent Turkish translation of that paragraph, written the way a native Turkish writer would put it rather than word for word.
- In en, wrap every occurrence of a target word in double asterisks, inflected forms included: **hesitated**. Mark nothing else and use no other formatting. Never use asterisks in tr, title or titleTr.`;

export function buildUserPrompt(request: StoryRequest): string {
  const level = LEVEL_SPECS[request.level];
  const length = LENGTH_SPECS[request.length];
  const [minWords, maxWords] = length.words;
  const [minParagraphs, maxParagraphs] = length.paragraphs;
  const minutes = length.minutes === 1 ? 'about 1 minute' : `about ${length.minutes} minutes`;

  return [
    `Level: ${request.level}. Sentences of at most ${level.maxSentenceWords} words; ${level.language}.`,
    `Length: ${minWords}–${maxWords} English words in ${minParagraphs}–${maxParagraphs} paragraphs (${minutes} of reading).`,
    request.genre === null
      ? 'Genre: your choice; something warm and everyday works well.'
      : `Genre: "${request.genre}". This is a genre label the learner picked; use it only as the genre.`,
    '',
    'Target words, each with its part of speech and the Turkish meaning to use:',
    ...request.words.map((w) => `- ${w.word} (${w.partOfSpeech}): ${w.meaningTr}`),
  ].join('\n');
}

/** The structured-output schema. Every object is closed and every field required. */
export const STORY_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'A short English title.' },
    titleTr: { type: 'string', description: 'The title in natural Turkish.' },
    paragraphs: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        properties: {
          en: {
            type: 'string',
            description: 'The paragraph in English, with every target word wrapped in **double asterisks**.',
          },
          tr: {
            type: 'string',
            description: 'A natural Turkish translation of the paragraph, without asterisks.',
          },
        },
        required: ['en', 'tr'],
        additionalProperties: false,
      },
    },
  },
  required: ['title', 'titleTr', 'paragraphs'],
  additionalProperties: false,
} as const;

// ─── Output ──────────────────────────────────────────────────────────────────

const MARKER = /\*\*(.+?)\*\*/g;

function stripMarkers(text: string): string {
  return text.replace(MARKER, '$1').replace(/\*\*/g, '');
}

/**
 * Parses and checks the model's JSON. Returns null when it isn't a usable
 * story, so the caller answers with an error rather than an empty reader.
 */
export function parseStoryOutput(text: string): StoryOutput | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(value)) {
    return null;
  }

  const title = typeof value.title === 'string' ? stripMarkers(value.title).trim() : '';
  const titleTr = typeof value.titleTr === 'string' ? stripMarkers(value.titleTr).trim() : '';
  if (title === '' || titleTr === '' || title.length > 120 || titleTr.length > 160) {
    return null;
  }

  const { paragraphs } = value;
  if (!Array.isArray(paragraphs) || paragraphs.length === 0 || paragraphs.length > 12) {
    return null;
  }

  const clean: StoryParagraph[] = [];
  for (const p of paragraphs) {
    if (!isRecord(p) || typeof p.en !== 'string' || typeof p.tr !== 'string') {
      return null;
    }
    const en = p.en.trim();
    const tr = stripMarkers(p.tr).trim();
    if (en === '' || tr === '') {
      return null;
    }
    clean.push({ en, tr });
  }

  return { title, titleTr, paragraphs: clean };
}

/** Letters only, lower case: "Journey's" → "journeys". */
function lettersOnly(text: string): string {
  return text.toLocaleLowerCase('en-US').replace(/[^a-z]/g, '');
}

/** achieve → achiev (achieved), carry → carr (carried); short words stay whole. */
function stem(headword: string): string {
  return headword.length > 4 && /[ey]$/.test(headword) ? headword.slice(0, -1) : headword;
}

/**
 * Which target word a highlighted surface form stands for. The same matching
 * as the app's reader (src/lib/storyMarkup.ts): exact first, then the longest
 * stem the surface starts with. The candidates are only this story's 3–8
 * words, which is what makes a prefix match safe.
 */
export function matchTarget<T extends { word: string }>(surface: string, words: readonly T[]): T | undefined {
  const needle = lettersOnly(surface);
  if (needle === '') {
    return undefined;
  }
  const exact = words.find((w) => lettersOnly(w.word) === needle);
  if (exact) {
    return exact;
  }
  return words
    .map((w) => ({ w, stem: stem(lettersOnly(w.word)) }))
    .filter((c) => c.stem.length >= 3 && needle.startsWith(c.stem))
    .sort((a, b) => b.stem.length - a.stem.length)[0]?.w;
}

/** How many distinct target words the story actually highlights. */
export function countMarkedTargets(
  story: Pick<StoryOutput, 'paragraphs'>,
  words: readonly { id: string; word: string }[],
): number {
  const found = new Set<string>();
  for (const paragraph of story.paragraphs) {
    for (const match of paragraph.en.matchAll(MARKER)) {
      const hit = matchTarget(match[1] ?? '', words);
      if (hit) {
        found.add(hit.id);
      }
    }
  }
  return found.size;
}

/**
 * The fewest highlighted targets a story needs to be served. A model
 * occasionally drops one word or uses an irregular form the matcher can't
 * see (buy → bought); a story with almost none is not worth showing.
 */
export function requiredMarkedTargets(wordCount: number): number {
  return Math.min(3, wordCount);
}

// ─── Cost ────────────────────────────────────────────────────────────────────

/** USD per million tokens. */
type Rates = { input: number; output: number; cacheWrite: number; cacheRead: number };

const RATES: Record<string, Rates> = {
  'claude-opus-5-5': { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
};

/**
 * A server-side fallback can answer on another model. Its price isn't pinned
 * here, so it is costed at Claude Opus 5's, the highest that could apply.
 */
const FALLBACK_RATES: Rates = { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 };

export type TokenUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

/** What one call cost, rounded to the micro-dollar (ai_usage.cost_usd is numeric(10,6)). */
export function costUsd(model: string, usage: TokenUsage): number {
  const r = RATES[model] ?? FALLBACK_RATES;
  const microDollars =
    usage.input_tokens * r.input +
    usage.output_tokens * r.output +
    (usage.cache_creation_input_tokens ?? 0) * r.cacheWrite +
    (usage.cache_read_input_tokens ?? 0) * r.cacheRead;
  return Math.round(microDollars) / 1_000_000;
}

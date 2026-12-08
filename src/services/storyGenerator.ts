import { MIN_STORY_WORDS } from '@/constants/story';
import { FALLBACK_LINE_ORDER, frames, wordLines } from '@/data/mockStoryLines';
import { matchTargetWord, parseMarkup } from '@/lib/storyMarkup';
import type { Story, StoryDraft, StoryLevel, StoryParagraph } from '@/types/story';
import type { PartOfSpeech, Word } from '@/types/word';

/**
 * Story generation — the app's only call to a language model.
 *
 * Two backends behind one function:
 *
 *   • Remote — set EXPO_PUBLIC_STORY_API_URL to an Edge Function (Supabase,
 *     Vercel, Cloudflare…) that calls Gemini, OpenAI or Claude. The model's API
 *     key lives in that function's secrets and never reaches the app.
 *   • Mock — when the variable is unset. Builds a real, readable story from
 *     hand-written lines, with a short artificial delay so the loading state
 *     is exercised too.
 *
 * Screens import only `generateStory` and `StoryGenerationError`; which
 * backend answered is recorded in `story.source` and nowhere else.
 *
 * ─── Edge Function contract ─────────────────────────────────────────────────
 *
 *   POST {EXPO_PUBLIC_STORY_API_URL}
 *   Authorization: Bearer {EXPO_PUBLIC_STORY_API_KEY}     (only if set)
 *   Content-Type: application/json
 *
 *   Request   { "level": "B1",
 *               "words": [{ "id": "achieve", "word": "achieve",
 *                           "partOfSpeech": "verb", "meaningTr": "başarmak" }] }
 *
 *   200       { "title": "…", "titleTr": "…",
 *               "paragraphs": [{ "en": "She wanted to **achieve** …",
 *                                "tr": "… başarmak istiyordu." }] }
 *
 *   429       daily quota used up — shown to the user as such
 *   other     any non-2xx is treated as a server error
 *
 * The function should instruct the model to wrap every target word in
 * **double asterisks** in `en` (inflected forms are fine: **achieved**), to
 * keep `tr` unmarked, and to answer with JSON only — e.g. Gemini's
 * `responseMimeType: "application/json"` or OpenAI's JSON response format.
 *
 * EXPO_PUBLIC_STORY_API_KEY is compiled into the app bundle and is readable by
 * anyone. Use a public token only (a Supabase anon key, for instance) — never
 * a model provider's key.
 */

const ENDPOINT = process.env.EXPO_PUBLIC_STORY_API_URL;
const PUBLIC_API_KEY = process.env.EXPO_PUBLIC_STORY_API_KEY;

/** Language models take 5–20 s for a story this size; past this something is wrong. */
const REMOTE_TIMEOUT_MS = 45_000;
const MOCK_LATENCY_MS = 1_200;

export type StoryErrorKind =
  | 'too_few_words'
  | 'network'
  | 'timeout'
  | 'quota'
  | 'server'
  | 'invalid_response'
  | 'cancelled';

/** `message` is already user-facing Turkish; screens show it as is. */
export class StoryGenerationError extends Error {
  readonly kind: StoryErrorKind;

  constructor(kind: StoryErrorKind, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'StoryGenerationError';
    this.kind = kind;
  }
}

const messages: Record<Exclude<StoryErrorKind, 'too_few_words'>, string> = {
  network: 'İnternet bağlantını kontrol edip tekrar dene.',
  timeout: 'Hikâye oluşturmak beklenenden uzun sürdü. Tekrar dene.',
  quota: 'Bugünlük hikâye hakkın doldu. Yarın yeni hikâyeler oluşturabilirsin.',
  server: 'Hikâye şu an oluşturulamadı. Biraz sonra tekrar dene.',
  invalid_response: 'Hikâye beklenmedik bir biçimde geldi. Tekrar dene.',
  cancelled: 'Hikâye oluşturma iptal edildi.',
};

export type GenerateStoryInput = {
  /** The target words, in the order they should be prioritised. */
  words: readonly Word[];
  level: StoryLevel;
  /** Abort when the screen that asked goes away. Rejects with kind 'cancelled'. */
  signal?: AbortSignal;
};

export function isRemoteGeneratorConfigured(): boolean {
  return Boolean(ENDPOINT);
}

export async function generateStory({ words, level, signal }: GenerateStoryInput): Promise<Story> {
  if (words.length < MIN_STORY_WORDS) {
    throw new StoryGenerationError(
      'too_few_words',
      `Hikâye için en az ${MIN_STORY_WORDS} kelime gerekiyor.`,
    );
  }

  const draft = ENDPOINT
    ? await requestRemoteDraft(ENDPOINT, words, level, signal)
    : await createMockDraft(words, level, signal);

  return {
    ...draft,
    id: createStoryId(),
    level,
    wordIds: words.map((w) => w.id),
    createdAt: Date.now(),
    source: ENDPOINT ? 'remote' : 'mock',
  };
}

// ─── Remote ──────────────────────────────────────────────────────────────────

type StoryRequestBody = {
  level: StoryLevel;
  words: { id: string; word: string; partOfSpeech: PartOfSpeech; meaningTr: string }[];
};

async function requestRemoteDraft(
  endpoint: string,
  words: readonly Word[],
  level: StoryLevel,
  signal: AbortSignal | undefined,
): Promise<StoryDraft> {
  const body: StoryRequestBody = {
    level,
    words: words.map(({ id, word, partOfSpeech, meaningTr }) => ({
      id,
      word,
      partOfSpeech,
      meaningTr,
    })),
  };

  // One controller for both reasons to stop: the caller gave up, or we did.
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REMOTE_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(PUBLIC_API_KEY ? { Authorization: `Bearer ${PUBLIC_API_KEY}` } : null),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (response.status === 429) {
      throw new StoryGenerationError('quota', messages.quota);
    }
    if (!response.ok) {
      throw new StoryGenerationError('server', messages.server, {
        cause: new Error(`HTTP ${response.status}`),
      });
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch (cause) {
      throw new StoryGenerationError('invalid_response', messages.invalid_response, { cause });
    }

    const draft = parseDraft(json);
    if (!draft || countMarkedTargets(draft, words) === 0) {
      throw new StoryGenerationError('invalid_response', messages.invalid_response);
    }
    return draft;
  } catch (cause) {
    if (cause instanceof StoryGenerationError) {
      throw cause;
    }
    if (signal?.aborted) {
      throw new StoryGenerationError('cancelled', messages.cancelled, { cause });
    }
    if (timedOut) {
      throw new StoryGenerationError('timeout', messages.timeout, { cause });
    }
    throw new StoryGenerationError('network', messages.network, { cause });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forwardAbort);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates the response by hand: one shape, not worth a schema library. */
export function parseDraft(value: unknown): StoryDraft | null {
  if (!isRecord(value)) {
    return null;
  }
  const { title, titleTr, paragraphs } = value;
  if (typeof title !== 'string' || title.trim() === '' || !Array.isArray(paragraphs)) {
    return null;
  }

  const parsed: StoryParagraph[] = [];
  for (const p of paragraphs) {
    if (!isRecord(p) || typeof p.en !== 'string' || p.en.trim() === '') {
      return null;
    }
    parsed.push({ en: p.en.trim(), tr: typeof p.tr === 'string' ? p.tr.trim() : '' });
  }
  if (parsed.length === 0) {
    return null;
  }

  return {
    title: title.trim(),
    titleTr: typeof titleTr === 'string' ? titleTr.trim() : '',
    paragraphs: parsed,
  };
}

/**
 * How many distinct target words the story actually highlights. Zero means the
 * model ignored the markup instruction, and a story without tappable words is
 * not worth showing. Fewer than all is accepted — models occasionally drop one.
 */
export function countMarkedTargets(draft: StoryDraft, words: readonly Word[]): number {
  const found = new Set<string>();
  for (const paragraph of draft.paragraphs) {
    for (const segment of parseMarkup(paragraph.en)) {
      if (segment.kind === 'target') {
        const hit = matchTargetWord(segment.text, words);
        if (hit) {
          found.add(hit.id);
        }
      }
    }
  }
  return found.size;
}

// ─── Mock ────────────────────────────────────────────────────────────────────

async function createMockDraft(
  words: readonly Word[],
  level: StoryLevel,
  signal: AbortSignal | undefined,
): Promise<StoryDraft> {
  await wait(MOCK_LATENCY_MS, signal);
  return composeMockStory(words, level);
}

/**
 * Intro, then one line per target word in plot order, then the outro —
 * grouped three sentences to a paragraph. Pure, so it can be tested directly.
 */
export function composeMockStory(words: readonly Word[], level: StoryLevel): StoryDraft {
  const frame = frames[level];

  const lines = words
    .map(
      (w) =>
        wordLines[w.id] ?? {
          order: FALLBACK_LINE_ORDER,
          en: `That evening she looked up one more word, **${w.word}**, and copied an example under it: "${w.example}"`,
          tr: `O akşam bir kelimeye daha baktı, ${w.word} (${w.meaningTr}), ve altına bir örnek yazdı: "${w.exampleTr}"`,
        },
    )
    .sort((a, b) => a.order - b.order);

  const sentences: StoryParagraph[] = [frame.intro, ...lines, frame.outro];

  const paragraphs: StoryParagraph[] = [];
  for (let i = 0; i < sentences.length; i += 3) {
    const group = sentences.slice(i, i + 3);
    paragraphs.push({
      en: group.map((s) => s.en).join(' '),
      tr: group.map((s) => s.tr).join(' '),
    });
  }

  return { title: frame.title, titleTr: frame.titleTr, paragraphs };
}

function wait(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new StoryGenerationError('cancelled', messages.cancelled));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new StoryGenerationError('cancelled', messages.cancelled));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort);
  });
}

function createStoryId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

import { MAX_STORY_WORDS, MIN_STORY_WORDS } from '@/constants/story';
import { FALLBACK_LINE_ORDER, frames, wordLines } from '@/data/mockStoryLines';
import { matchTargetWord, parseMarkup } from '@/lib/storyMarkup';
import type { Story, StoryDraft, StoryLength, StoryLevel, StoryParagraph } from '@/types/story';
import type { PartOfSpeech, Word } from '@/types/word';

/**
 * Story generation without any I/O of its own: the request, the response,
 * the error mapping, the sample story and the order of work. The network
 * comes in as a `StoryBackend`, so the whole flow runs in the Node test
 * suite against a fake one. src/services/storyGenerator.ts binds it to the
 * `generate-story` Edge Function (supabase/functions/generate-story).
 */

export type StoryErrorKind =
  | 'too_few_words'
  | 'too_many_words'
  | 'network'
  | 'timeout'
  | 'quota'
  | 'server'
  | 'invalid_response'
  | 'cancelled';

/** `message` is user-facing Turkish; screens show it as is. */
export class StoryGenerationError extends Error {
  readonly kind: StoryErrorKind;
  /** For `quota`: when the day's stories come back (epoch ms), when the server said. */
  readonly resetsAt: number | null;

  constructor(
    kind: StoryErrorKind,
    message: string,
    options?: { cause?: unknown; resetsAt?: number | null },
  ) {
    super(message, options?.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'StoryGenerationError';
    this.kind = kind;
    this.resetsAt = options?.resetsAt ?? null;
  }

  /** Worth a "Tekrar dene" button: the same request may well work in a minute. */
  get retryable(): boolean {
    return this.kind === 'network' || this.kind === 'timeout' || this.kind === 'server';
  }
}

export const STORY_ERROR_MESSAGES: Record<Exclude<StoryErrorKind, 'too_few_words' | 'too_many_words'>, string> =
  {
    network: 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.',
    timeout: 'Hikâye beklenenden uzun sürdü. Biraz sonra tekrar dene.',
    quota: 'Bugünkü hikâye hakların doldu.',
    server: 'Hikâye şu an yazılamadı. Biraz sonra tekrar dene.',
    invalid_response: 'Hikâye beklenmedik bir biçimde geldi. Tekrar dene.',
    cancelled: 'Hikâye oluşturma iptal edildi.',
  };

// ─── Request ─────────────────────────────────────────────────────────────────

export type StoryRequestBody = {
  level: StoryLevel;
  length: StoryLength;
  genre?: string;
  words: { id: string; word: string; partOfSpeech: PartOfSpeech; meaningTr: string }[];
};

/** The body generate-story validates (supabase/functions/_shared/story.ts). */
export function buildStoryRequest(
  words: readonly Word[],
  level: StoryLevel,
  length: StoryLength,
  genre?: string | null,
): StoryRequestBody {
  const cleanGenre = genre?.trim().replace(/\s+/g, ' ') ?? '';
  return {
    level,
    length,
    ...(cleanGenre === '' ? null : { genre: cleanGenre }),
    words: words.map(({ id, word, partOfSpeech, meaningTr }) => ({ id, word, partOfSpeech, meaningTr })),
  };
}

// ─── Response ────────────────────────────────────────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates a story by hand: one shape, not worth a schema library. */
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

export type StoryResponse = {
  /** The server's id for the story; a cache hit returns the same id to everyone who asks. */
  id: string;
  draft: StoryDraft;
  cached: boolean;
  /** Stories left today; null when the server didn't say (cache hits). */
  remaining: number | null;
};

/** A 200 from generate-story: `{ id, title, titleTr, paragraphs, cached, remaining }`. */
export function parseStoryResponse(value: unknown): StoryResponse | null {
  const draft = parseDraft(value);
  if (!draft || !isRecord(value) || typeof value.id !== 'string' || value.id.trim() === '') {
    return null;
  }
  const remaining =
    typeof value.remaining === 'number' && Number.isFinite(value.remaining) ? Math.max(0, value.remaining) : null;
  return { id: value.id, draft, cached: value.cached === true, remaining };
}

/**
 * How many distinct target words the story actually highlights. Zero means
 * the markup instruction was ignored, and a story without tappable words is
 * not worth showing. Fewer than all is accepted: the server already checks
 * its own threshold.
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

// ─── Quota ───────────────────────────────────────────────────────────────────

export type StoryQuota = { limit: number; used: number; remaining: number; resetsAt: number };

/** The `story_quota()` RPC's answer: `{ limit, used, remaining, resets_at }`. */
export function parseQuota(value: unknown): StoryQuota | null {
  if (!isRecord(value)) {
    return null;
  }
  const { limit, used, remaining, resets_at: resetsAt } = value;
  const numbers = [limit, used, remaining, resetsAt];
  if (!numbers.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return null;
  }
  return {
    limit: limit as number,
    used: used as number,
    remaining: Math.max(0, remaining as number),
    resetsAt: resetsAt as number,
  };
}

// ─── Failures ────────────────────────────────────────────────────────────────

/** What a failed call came to, with the transport's own error classes left behind. */
export type InvokeFailure =
  | { type: 'http'; status: number; body: unknown }
  /** No answer at all: offline, DNS, TLS, or the Supabase relay failed. */
  | { type: 'network' }
  | { type: 'unknown' };

export type InvokeOutcome = { ok: true; data: unknown } | ({ ok: false } & InvokeFailure);

/**
 * What the app does about a failure: show an error, or — when the model
 * declined or wrote something unusable — show a sample story instead. Those
 * failures cost the learner nothing on the server, so the sample says so.
 */
export function classifyFailure(failure: InvokeFailure): StoryGenerationError | 'sample' {
  if (failure.type === 'network') {
    return new StoryGenerationError('network', STORY_ERROR_MESSAGES.network);
  }
  if (failure.type === 'unknown') {
    return new StoryGenerationError('server', STORY_ERROR_MESSAGES.server);
  }
  const code = isRecord(failure.body) && typeof failure.body.error === 'string' ? failure.body.error : null;
  if (failure.status === 429 || code === 'quota') {
    const resetsAt =
      isRecord(failure.body) && typeof failure.body.resetsAt === 'number' ? failure.body.resetsAt : null;
    return new StoryGenerationError('quota', STORY_ERROR_MESSAGES.quota, { resetsAt });
  }
  if (failure.status === 502 && (code === 'refusal' || code === 'incomplete' || code === 'invalid_output')) {
    return 'sample';
  }
  return new StoryGenerationError('server', STORY_ERROR_MESSAGES.server, {
    cause: new Error(`generate-story ${failure.status}${code ? ` ${code}` : ''}`),
  });
}

// ─── Sample stories ──────────────────────────────────────────────────────────

/**
 * Intro, then one line per target word in plot order, then the outro —
 * grouped three sentences to a paragraph. Pure, so it is tested directly.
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

// ─── The flow ────────────────────────────────────────────────────────────────

/** The network, as the flow needs it. Null means a build without a backend. */
export type StoryBackend = {
  /** False when there is no user to ask as (offline at first launch, sign-ins off). */
  ensureSession: () => Promise<boolean>;
  invoke: (body: StoryRequestBody, signal: AbortSignal) => Promise<InvokeOutcome>;
};

export type GenerateStoryInput = {
  words: readonly Word[];
  level: StoryLevel;
  length: StoryLength;
  genre?: string | null;
  /** Abort when the learner cancels; rejects with kind 'cancelled'. */
  signal?: AbortSignal;
};

export type GenerateStoryResult = {
  story: Story;
  /** Stories left today, when the server said. */
  remaining: number | null;
};

export type StoryRuntime = {
  now: () => number;
  newId: () => string;
  /** The sample generator's pretend latency, so the loading state is seen. */
  sampleDelayMs: number;
  /** A story takes 10–60 s; the Edge Function gives up at 110 s. */
  timeoutMs: number;
};

const DEFAULT_RUNTIME: StoryRuntime = {
  now: () => Date.now(),
  newId: () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
  sampleDelayMs: 1_200,
  timeoutMs: 120_000,
};

export async function runStoryGeneration(
  input: GenerateStoryInput,
  backend: StoryBackend | null,
  runtime: Partial<StoryRuntime> = {},
): Promise<GenerateStoryResult> {
  const rt = { ...DEFAULT_RUNTIME, ...runtime };
  const { words, level, length, signal } = input;

  if (words.length < MIN_STORY_WORDS) {
    throw new StoryGenerationError('too_few_words', `Hikâye için en az ${MIN_STORY_WORDS} kelime seç.`);
  }
  if (words.length > MAX_STORY_WORDS) {
    throw new StoryGenerationError('too_many_words', `Bir hikâyede en fazla ${MAX_STORY_WORDS} kelime olabilir.`);
  }
  if (signal?.aborted) {
    throw new StoryGenerationError('cancelled', STORY_ERROR_MESSAGES.cancelled);
  }

  const sample = async (reason: 'no-backend' | 'not-written'): Promise<GenerateStoryResult> => {
    await wait(rt.sampleDelayMs, signal);
    return {
      story: {
        ...composeMockStory(words, level),
        id: rt.newId(),
        level,
        length,
        genre: input.genre ?? null,
        wordIds: words.map((w) => w.id),
        createdAt: rt.now(),
        source: 'mock',
        sampleReason: reason,
      },
      remaining: null,
    };
  };

  if (!backend) {
    return sample('no-backend');
  }

  if (!(await backend.ensureSession())) {
    throw new StoryGenerationError('network', STORY_ERROR_MESSAGES.network);
  }
  if (signal?.aborted) {
    throw new StoryGenerationError('cancelled', STORY_ERROR_MESSAGES.cancelled);
  }

  // One controller for both reasons to stop: the learner cancelled, or we gave up.
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, rt.timeoutMs);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort);

  let outcome: InvokeOutcome;
  try {
    outcome = await backend.invoke(buildStoryRequest(words, level, length, input.genre), controller.signal);
  } catch (cause) {
    outcome = { ok: false, type: 'unknown' };
    if (!signal?.aborted && !timedOut) {
      throw new StoryGenerationError('server', STORY_ERROR_MESSAGES.server, { cause });
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forwardAbort);
  }

  if (signal?.aborted) {
    throw new StoryGenerationError('cancelled', STORY_ERROR_MESSAGES.cancelled);
  }
  if (timedOut) {
    throw new StoryGenerationError('timeout', STORY_ERROR_MESSAGES.timeout);
  }

  if (!outcome.ok) {
    const verdict = classifyFailure(outcome);
    if (verdict === 'sample') {
      return sample('not-written');
    }
    throw verdict;
  }

  const response = parseStoryResponse(outcome.data);
  if (!response || countMarkedTargets(response.draft, words) === 0) {
    throw new StoryGenerationError('invalid_response', STORY_ERROR_MESSAGES.invalid_response);
  }
  return {
    story: {
      ...response.draft,
      id: response.id,
      level,
      length,
      genre: input.genre ?? null,
      wordIds: words.map((w) => w.id),
      createdAt: rt.now(),
      source: 'remote',
      cached: response.cached,
    },
    remaining: response.remaining,
  };
}

function wait(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new StoryGenerationError('cancelled', STORY_ERROR_MESSAGES.cancelled));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new StoryGenerationError('cancelled', STORY_ERROR_MESSAGES.cancelled));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort);
  });
}

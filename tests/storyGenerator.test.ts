import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { describeQuota, formatResetTime, storyLevelFor } from '@/components/story/storyOptions';
import { getWordsByIds } from '@/data/words';
import {
  buildStoryRequest,
  classifyFailure,
  composeMockStory,
  countMarkedTargets,
  type InvokeOutcome,
  parseQuota,
  parseStoryResponse,
  runStoryGeneration,
  type StoryBackend,
  StoryGenerationError,
  type StoryRequestBody,
} from '@/services/storyCore';
import type { Word } from '@/types/word';

const words: Word[] = getWordsByIds(['journey', 'afford', 'curious', 'habit', 'achieve']);
const runtime = { now: () => 1_000, newId: () => 'local-1', sampleDelayMs: 0, timeoutMs: 5_000 };

function goodResponse(overrides: Record<string, unknown> = {}) {
  return {
    id: 'srv-1',
    title: 'The Long Way Home',
    titleTr: 'Eve Giden Uzun Yol',
    paragraphs: [
      { en: 'The **journey** was long, and she could not **afford** a taxi.', tr: 'Yolculuk uzundu.' },
      { en: 'A **curious** dog followed her home.', tr: 'Meraklı bir köpek onu izledi.' },
    ],
    cached: false,
    remaining: 2,
    ...overrides,
  };
}

/** A fake Edge Function: records what it was sent, answers with `outcome`. */
function backend(outcome: InvokeOutcome | ((signal: AbortSignal) => Promise<InvokeOutcome>), session = true) {
  const sent: StoryRequestBody[] = [];
  const fake: StoryBackend = {
    ensureSession: async () => session,
    invoke: async (body, signal) => {
      sent.push(body);
      return typeof outcome === 'function' ? outcome(signal) : outcome;
    },
  };
  return { fake, sent };
}

async function rejection(promise: Promise<unknown>): Promise<StoryGenerationError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof StoryGenerationError, `expected a StoryGenerationError, got ${String(error)}`);
    return error;
  }
  assert.fail('expected the promise to reject');
}

describe('the test fixture', () => {
  it('has five real words', () => {
    assert.equal(words.length, 5);
  });
});

describe('buildStoryRequest', () => {
  it('sends only what the function reads, with the genre tidied or left out', () => {
    const body = buildStoryRequest(words.slice(0, 3), 'B1', 'medium', '  science   fiction ');
    assert.deepEqual(body, {
      level: 'B1',
      length: 'medium',
      genre: 'science fiction',
      words: words.slice(0, 3).map((w) => ({
        id: w.id,
        word: w.word,
        partOfSpeech: w.partOfSpeech,
        meaningTr: w.meaningTr,
      })),
    });
    assert.equal('genre' in buildStoryRequest(words.slice(0, 3), 'A2', 'short', '   '), false);
    assert.equal('genre' in buildStoryRequest(words.slice(0, 3), 'A2', 'short', null), false);
  });
});

describe('parseStoryResponse', () => {
  it('maps a 200 from generate-story', () => {
    const parsed = parseStoryResponse(goodResponse());
    assert.equal(parsed?.id, 'srv-1');
    assert.equal(parsed?.cached, false);
    assert.equal(parsed?.remaining, 2);
    assert.equal(parsed?.draft.paragraphs.length, 2);
    assert.equal(parsed?.draft.titleTr, 'Eve Giden Uzun Yol');
  });

  it('keeps an unknown remaining count unknown, and never negative', () => {
    assert.equal(parseStoryResponse(goodResponse({ cached: true, remaining: null }))?.remaining, null);
    assert.equal(parseStoryResponse(goodResponse({ remaining: -1 }))?.remaining, 0);
  });

  it('rejects a story without an id or paragraphs', () => {
    assert.equal(parseStoryResponse(goodResponse({ id: '' })), null);
    assert.equal(parseStoryResponse(goodResponse({ paragraphs: [] })), null);
    assert.equal(parseStoryResponse(goodResponse({ paragraphs: [{ en: ' ', tr: 'x' }] })), null);
    assert.equal(parseStoryResponse('not json'), null);
  });
});

describe('parseQuota', () => {
  it('reads story_quota()', () => {
    assert.deepEqual(parseQuota({ limit: 3, used: 1, remaining: 2, resets_at: 99 }), {
      limit: 3,
      used: 1,
      remaining: 2,
      resetsAt: 99,
    });
  });

  it('rejects anything else', () => {
    assert.equal(parseQuota(null), null);
    assert.equal(parseQuota({ limit: 3, used: 1, remaining: 2 }), null);
    assert.equal(parseQuota({ limit: '3', used: 1, remaining: 2, resets_at: 99 }), null);
  });
});

describe('classifyFailure', () => {
  it('turns a 429 into a quota error that knows when it resets', () => {
    const verdict = classifyFailure({ type: 'http', status: 429, body: { error: 'quota', remaining: 0, resetsAt: 42 } });
    assert.ok(verdict instanceof StoryGenerationError);
    assert.equal(verdict.kind, 'quota');
    assert.equal(verdict.resetsAt, 42);
    assert.equal(verdict.retryable, false);
  });

  it('answers a declined or unusable story with a sample', () => {
    for (const error of ['refusal', 'incomplete', 'invalid_output']) {
      assert.equal(classifyFailure({ type: 'http', status: 502, body: { error } }), 'sample', error);
    }
  });

  it('treats an upstream outage, a bad token and odd answers as retryable server errors', () => {
    for (const failure of [
      { type: 'http' as const, status: 502, body: { error: 'upstream' } },
      { type: 'http' as const, status: 500, body: { error: 'server' } },
      { type: 'http' as const, status: 401, body: null },
      { type: 'unknown' as const },
    ]) {
      const verdict = classifyFailure(failure);
      assert.ok(verdict instanceof StoryGenerationError);
      assert.equal(verdict.kind, 'server');
      assert.equal(verdict.retryable, true);
    }
  });

  it('calls no answer at all a network error', () => {
    const verdict = classifyFailure({ type: 'network' });
    assert.ok(verdict instanceof StoryGenerationError);
    assert.equal(verdict.kind, 'network');
  });
});

describe('composeMockStory', () => {
  it('highlights every word it was given, including one it has no line for', () => {
    const unknown: Word = { ...words[0]!, id: 'zzz-unknown', word: 'lantern', example: 'A lantern lit the way.' };
    const draft = composeMockStory([...words.slice(0, 3), unknown], 'B1');
    assert.equal(countMarkedTargets(draft, [...words.slice(0, 3), unknown]), 4);
    assert.ok(draft.paragraphs.every((p) => p.en.length > 0 && p.tr.length > 0));
  });
});

describe('runStoryGeneration', () => {
  it('writes a labelled sample when the build has no backend', async () => {
    const { story, remaining } = await runStoryGeneration(
      { words: words.slice(0, 3), level: 'A2', length: 'short' },
      null,
      runtime,
    );
    assert.equal(story.source, 'mock');
    assert.equal(story.sampleReason, 'no-backend');
    assert.equal(story.id, 'local-1');
    assert.deepEqual(story.wordIds, words.slice(0, 3).map((w) => w.id));
    assert.equal(remaining, null);
  });

  it('keeps the server id, the cache flag and the remaining count', async () => {
    const { fake, sent } = backend({ ok: true, data: goodResponse({ cached: true, remaining: 1 }) });
    const { story, remaining } = await runStoryGeneration(
      { words: words.slice(0, 3), level: 'B1', length: 'long', genre: 'mystery' },
      fake,
      runtime,
    );
    assert.equal(story.id, 'srv-1');
    assert.equal(story.source, 'remote');
    assert.equal(story.cached, true);
    assert.equal(story.length, 'long');
    assert.equal(story.genre, 'mystery');
    assert.equal(remaining, 1);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.genre, 'mystery');
    assert.equal(sent[0]?.words.length, 3);
  });

  it('refuses fewer than three or more than eight words without calling out', async () => {
    const { fake, sent } = backend({ ok: true, data: goodResponse() });
    assert.equal(
      (await rejection(runStoryGeneration({ words: words.slice(0, 2), level: 'B1', length: 'short' }, fake, runtime)))
        .kind,
      'too_few_words',
    );
    const nine = Array.from({ length: 9 }, (_, i) => ({ ...words[0]!, id: `w${i}` }));
    assert.equal(
      (await rejection(runStoryGeneration({ words: nine, level: 'B1', length: 'short' }, fake, runtime))).kind,
      'too_many_words',
    );
    assert.equal(sent.length, 0);
  });

  it('reports the quota with its reset time', async () => {
    const { fake } = backend({ ok: false, type: 'http', status: 429, body: { error: 'quota', resetsAt: 7 } });
    const error = await rejection(
      runStoryGeneration({ words: words.slice(0, 3), level: 'B1', length: 'short' }, fake, runtime),
    );
    assert.equal(error.kind, 'quota');
    assert.equal(error.resetsAt, 7);
  });

  it('falls back to a sample, said to be one, when the model declines', async () => {
    const { fake } = backend({ ok: false, type: 'http', status: 502, body: { error: 'refusal' } });
    const { story } = await runStoryGeneration({ words: words.slice(0, 3), level: 'B2', length: 'short' }, fake, runtime);
    assert.equal(story.source, 'mock');
    assert.equal(story.sampleReason, 'not-written');
    assert.equal(story.level, 'B2');
  });

  it('is a network error when there is no session or no connection', async () => {
    const offline = backend({ ok: false, type: 'network' });
    assert.equal(
      (await rejection(runStoryGeneration({ words: words.slice(0, 3), level: 'B1', length: 'short' }, offline.fake, runtime)))
        .kind,
      'network',
    );
    const noSession = backend({ ok: true, data: goodResponse() }, false);
    assert.equal(
      (
        await rejection(
          runStoryGeneration({ words: words.slice(0, 3), level: 'B1', length: 'short' }, noSession.fake, runtime),
        )
      ).kind,
      'network',
    );
    assert.equal(noSession.sent.length, 0);
  });

  it('rejects a story that highlights none of the words', async () => {
    const { fake } = backend({
      ok: true,
      data: goodResponse({ paragraphs: [{ en: 'Nothing is marked here.', tr: 'Hiçbir şey işaretli değil.' }] }),
    });
    assert.equal(
      (await rejection(runStoryGeneration({ words: words.slice(0, 3), level: 'B1', length: 'short' }, fake, runtime)))
        .kind,
      'invalid_response',
    );
  });

  /** Like supabase-js: an aborted request comes back as a network failure. */
  const hangs = (signal: AbortSignal) =>
    new Promise<InvokeOutcome>((resolve) => {
      signal.addEventListener('abort', () => resolve({ ok: false, type: 'network' }));
    });

  it('reports a cancel as a cancel, not a network error', async () => {
    const { fake } = backend(hangs);
    const controller = new AbortController();
    const pending = runStoryGeneration(
      { words: words.slice(0, 3), level: 'B1', length: 'short', signal: controller.signal },
      fake,
      runtime,
    );
    setTimeout(() => controller.abort(), 5);
    assert.equal((await rejection(pending)).kind, 'cancelled');
  });

  it('gives up after the timeout', async () => {
    const { fake } = backend(hangs);
    const error = await rejection(
      runStoryGeneration({ words: words.slice(0, 3), level: 'B1', length: 'short' }, fake, { ...runtime, timeoutMs: 10 }),
    );
    assert.equal(error.kind, 'timeout');
    assert.equal(error.retryable, true);
  });
});

describe('the quota line', () => {
  const now = new Date(2026, 11, 19, 15, 0).getTime();
  const midnight = new Date(2026, 11, 20, 0, 0).getTime();

  it('says how many stories are left today', () => {
    const quota = { limit: 3, used: 1, remaining: 2, resetsAt: midnight };
    assert.deepEqual(describeQuota({ configured: true, checked: true, quota, now }), {
      text: 'Bugün 2 hikâye kaldı',
      exhausted: false,
    });
  });

  it('says when a used-up quota comes back, and rests the button', () => {
    const quota = { limit: 3, used: 3, remaining: 0, resetsAt: midnight };
    const line = describeQuota({ configured: true, checked: true, quota, now });
    assert.equal(line.exhausted, true);
    assert.equal(line.text, 'Bugünkü 3 hikâyeni kullandın. Yenilenme: yarın 00:00.');
    // Past the reset the old count is stale: the button works again.
    assert.equal(describeQuota({ configured: true, checked: true, quota, now: midnight + 1 }).exhausted, false);
  });

  it('is honest when there is no backend or no answer', () => {
    assert.match(describeQuota({ configured: false, checked: true, quota: null, now }).text, /örnek/);
    assert.match(describeQuota({ configured: true, checked: true, quota: null, now }).text, /internet/);
    assert.equal(describeQuota({ configured: true, checked: false, quota: null, now }).exhausted, false);
  });

  it('formats the reset time by day', () => {
    assert.equal(formatResetTime(midnight, now), 'yarın 00:00');
    assert.equal(formatResetTime(new Date(2026, 11, 19, 23, 30).getTime(), now), 'bugün 23:30');
    assert.equal(formatResetTime(new Date(2026, 11, 22, 0, 0).getTime(), now), '22 Ara 00:00');
  });
});

describe('storyLevelFor', () => {
  it('clamps the learner level into the story levels', () => {
    assert.deepEqual(
      (['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const).map(storyLevelFor),
      ['A2', 'A2', 'B1', 'B2', 'B2', 'B2'],
    );
  });
});

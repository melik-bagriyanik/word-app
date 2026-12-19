import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { statusLine } from '@/components/detail/statusLine';
import {
  EMPTY_TALLY,
  intervalPreview,
  parseIdsParam,
  recordGrade,
  reviewQueue,
  summarize,
} from '@/srs/reviewSession';
import { NEW_STATE } from '@/srs/scheduler';
import type { SrsState } from '@/types/srs';

describe('parseIdsParam', () => {
  it('splits, trims, drops blanks and repeats', () => {
    assert.deepEqual(parseIdsParam('a, b,,a,c '), ['a', 'b', 'c']);
  });

  it('accepts a repeated param and nothing at all', () => {
    assert.deepEqual(parseIdsParam(['a,b', 'c', 'b']), ['a', 'b', 'c']);
    assert.deepEqual(parseIdsParam(undefined), []);
    assert.deepEqual(parseIdsParam(''), []);
  });
});

describe('reviewQueue', () => {
  const exists = (id: string) => id !== 'gone';

  it('takes the requested words over the due ones', () => {
    assert.deepEqual(reviewQueue({ requested: ['x', 'y'], due: ['a', 'b'], exists }), ['x', 'y']);
  });

  it('falls back to what is due', () => {
    assert.deepEqual(reviewQueue({ requested: [], due: ['a', 'b'], exists }), ['a', 'b']);
  });

  it('drops words the corpus no longer has', () => {
    assert.deepEqual(reviewQueue({ requested: ['x', 'gone', 'y'], due: [], exists }), ['x', 'y']);
    assert.deepEqual(reviewQueue({ requested: [], due: ['gone'], exists }), []);
  });
});

describe('the tally', () => {
  it('keeps the first answer per word', () => {
    let tally = EMPTY_TALLY;
    tally = recordGrade(tally, 'a', 0);
    tally = recordGrade(tally, 'b', 2);
    tally = recordGrade(tally, 'a', 3); // the requeued repeat, remembered this time
    tally = recordGrade(tally, 'c', 1);
    assert.deepEqual(summarize(tally), { retained: ['b', 'c'], forgotten: ['a'] });
  });

  it('is empty before any answer', () => {
    assert.deepEqual(summarize(EMPTY_TALLY), { retained: [], forgotten: [] });
  });
});

describe('intervalPreview', () => {
  const now = new Date(2026, 2, 10, 9).getTime();

  it('labels a new word', () => {
    assert.equal(intervalPreview(NEW_STATE, 0, now), '10 dk sonra');
    assert.equal(intervalPreview(NEW_STATE, 1, now), 'yarın');
    assert.equal(intervalPreview(NEW_STATE, 2, now), 'yarın');
    assert.equal(intervalPreview(NEW_STATE, 3, now), '3 gün sonra');
  });

  it('labels a word in review', () => {
    const state: SrsState = { ...NEW_STATE, status: 'review', box: 3, intervalDays: 4, reps: 4 };
    assert.equal(intervalPreview(state, 1, now), '2 gün sonra'); // box held, ease 2.35, ×0.6
    assert.equal(intervalPreview(state, 2, now), '8 gün sonra'); // box 4
    assert.equal(intervalPreview(state, 3, now), '3 hafta sonra'); // box 5, ×1.3 → 21 days
  });
});

describe('the detail status line', () => {
  const now = new Date(2026, 2, 10, 9).getTime();
  const tomorrow = new Date(2026, 2, 11).getTime();

  it('names the state and, while scheduled, the next review', () => {
    assert.equal(statusLine(null, now), 'Yeni');
    assert.equal(statusLine({ status: 'review', dueAt: tomorrow }, now), 'Tekrarda · sonraki tekrar: yarın');
    assert.equal(statusLine({ status: 'learning', dueAt: now - 1 }, now), 'Öğreniliyor · tekrar zamanı geldi');
    assert.equal(statusLine({ status: 'learned', dueAt: tomorrow }, now), 'Öğrenildi');
    assert.equal(statusLine({ status: 'suspended', dueAt: tomorrow }, now), 'Askıda · tekrarlarda çıkmıyor');
  });
});

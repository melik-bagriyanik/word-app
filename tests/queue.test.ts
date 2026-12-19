import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildQueue, levelPreference, orderNewWords, REVIEW_CAP, requeueIndex } from '@/srs/queue';
import type { CefrLevel } from '@/types/word';

describe('levelPreference', () => {
  it('own level, one below, one above, then outward', () => {
    assert.deepEqual(levelPreference('B1'), ['B1', 'A2', 'B2', 'A1', 'C1', 'C2']);
    assert.deepEqual(levelPreference('A1'), ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
    assert.deepEqual(levelPreference('C1'), ['C1', 'B2', 'C2', 'B1', 'A2', 'A1']);
  });
});

describe('orderNewWords', () => {
  const words: { id: string; level: CefrLevel }[] = [
    { id: 'a2-1', level: 'A2' },
    { id: 'b2-1', level: 'B2' },
    { id: 'b1-1', level: 'B1' },
    { id: 'a2-2', level: 'A2' },
    { id: 'b1-2', level: 'B1' },
  ];

  it('orders by level preference and keeps corpus order within a level', () => {
    assert.deepEqual(orderNewWords(words, 'B1', new Set()), ['b1-1', 'b1-2', 'a2-1', 'a2-2', 'b2-1']);
  });

  it('skips words already seen', () => {
    assert.deepEqual(orderNewWords(words, 'B1', new Set(['b1-1', 'a2-2'])), ['b1-2', 'a2-1', 'b2-1']);
  });
});

describe('buildQueue', () => {
  it('interleaves three reviews to one new word', () => {
    const q = buildQueue({ due: ['r1', 'r2', 'r3', 'r4', 'r5'], fresh: ['n1', 'n2', 'n3'], newQuota: 3 });
    assert.deepEqual(q, ['r1', 'r2', 'r3', 'n1', 'r4', 'r5', 'n2', 'n3']);
  });

  it('respects the new-word quota', () => {
    const q = buildQueue({ due: [], fresh: ['n1', 'n2', 'n3'], newQuota: 2 });
    assert.deepEqual(q, ['n1', 'n2']);
    assert.deepEqual(buildQueue({ due: ['r1'], fresh: ['n1'], newQuota: -4 }), ['r1']);
  });

  it('caps reviews so a backlog never becomes a wall', () => {
    const due = Array.from({ length: 100 }, (_, i) => `r${i}`);
    const q = buildQueue({ due, fresh: [], newQuota: 0 });
    assert.equal(q.length, REVIEW_CAP);
    assert.equal(q[0], 'r0');
  });

  it('never shows a word twice', () => {
    const q = buildQueue({ due: ['x', 'r1'], fresh: ['x', 'n1'], newQuota: 5 });
    assert.deepEqual(q, ['x', 'r1', 'n1']);
  });
});

describe('requeueIndex', () => {
  it('puts a missed word four cards later, or last', () => {
    assert.equal(requeueIndex(10), 4);
    assert.equal(requeueIndex(2), 2);
    assert.equal(requeueIndex(0), 0);
  });
});

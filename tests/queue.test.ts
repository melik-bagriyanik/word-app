import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { levelPreference, orderNewWords } from '@/srs/queue';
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

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { answer, savedUserWords, setSaved, setStatus, wordStatuses } from '@/db/progress';
import { levelSlug, resolveBrowseSlug } from '@/lib/browse';
import { arrangeSaved, NO_FILTER, savedFacets, type SavedEntry } from '@/lib/savedList';
import { buildHeatmap, groupProgress, heatLevel, heatmapStart, weekdayIndex } from '@/lib/stats';
import type { DayStats, WordStatus } from '@/types/srs';
import type { CefrLevel, Word } from '@/types/word';

import { memorySql, testClock } from './helpers/memorySql';

const LEVELS: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function day(key: string, cards: number, goal = 10, goalMet = cards >= goal): DayStats {
  return { day: key, cards, newLearned: 0, reviewed: 0, correct: 0, goal, goalMet, secondsActive: 0 };
}

function word(id: string, level: CefrLevel, categories: Word['categories'] = []): Word {
  return {
    id,
    word: id,
    phonetic: '',
    partOfSpeech: 'noun',
    level,
    meaningTr: id,
    example: '',
    exampleTr: '',
    categories,
  };
}

function entry(w: Word, savedAt: number, status: WordStatus = 'new'): SavedEntry {
  return { word: w, savedAt, status, dueAt: null };
}

describe('heatmap', () => {
  it('starts weeks on Monday', () => {
    assert.equal(weekdayIndex('2026-12-14'), 0); // Monday
    assert.equal(weekdayIndex('2026-12-19'), 5); // Saturday
    assert.equal(weekdayIndex('2026-12-20'), 6); // Sunday
  });

  it('opens on the Monday eleven weeks before the current week, whatever today is', () => {
    assert.equal(heatmapStart('2026-12-14'), '2026-09-28');
    assert.equal(heatmapStart('2026-12-19'), '2026-09-28');
    assert.equal(heatmapStart('2026-12-20'), '2026-09-28');
    assert.equal(heatmapStart('2026-12-21'), '2026-10-05');
  });

  it('grades a day against the goal in force that day', () => {
    assert.equal(heatLevel(0, 10, false), 0);
    assert.equal(heatLevel(3, 10, false), 1);
    assert.equal(heatLevel(4, 10, false), 2);
    assert.equal(heatLevel(7, 10, false), 3);
    assert.equal(heatLevel(10, 10, false), 4);
    assert.equal(heatLevel(12, 10, false), 4);
    // The goal flag is sticky: met under a goal of 5, later raised to 20.
    assert.equal(heatLevel(5, 20, true), 4);
  });

  it('lays out twelve Monday-to-Sunday columns, today in the last, the future blank', () => {
    const map = buildHeatmap(
      [
        day('2026-09-27', 30), // the Sunday before the window: ignored
        day('2026-12-15', 7),
        day('2026-12-16', 1),
        day('2026-12-17', 4),
        day('2026-12-18', 10),
      ],
      '2026-12-19',
    );

    assert.equal(map.weeks.length, 12);
    assert.ok(map.weeks.every((w) => w.length === 7));
    assert.equal(map.first, '2026-09-28');
    assert.equal(map.weeks[0]![0]!.day, '2026-09-28');
    assert.equal(map.weeks[11]![5]!.day, '2026-12-19');
    assert.equal(map.weeks[11]![5]!.future, false);
    assert.equal(map.weeks[11]![6]!.future, true);
    assert.deepEqual(
      map.weeks[11]!.slice(0, 5).map((c) => c.level),
      [0, 3, 1, 2, 4],
    );
    assert.equal(map.activeDays, 4);
    assert.equal(map.goalDays, 1);
    assert.equal(map.cards, 22);
  });
});

describe('progress by group', () => {
  it('counts every word in each of its groups; only answered words count as seen', () => {
    const words = [
      word('a', 'A2', ['food', 'home']),
      word('b', 'A2', ['food']),
      word('c', 'B1', ['food']),
      word('d', 'B1', []),
    ];
    const statuses = new Map<string, WordStatus>([
      ['a', 'learned'],
      ['b', 'suspended'],
      ['c', 'learning'],
    ]);
    const byCategory = groupProgress(words, (w) => w.categories ?? [], (w) => statuses.get(w.id));
    assert.deepEqual(byCategory.get('food'), { total: 3, seen: 2, learned: 1 });
    assert.deepEqual(byCategory.get('home'), { total: 1, seen: 1, learned: 1 });
    assert.equal(byCategory.has('travel'), false);

    const byLevel = groupProgress(words, (w) => [w.level], (w) => statuses.get(w.id));
    assert.deepEqual(byLevel.get('A2'), { total: 2, seen: 1, learned: 1 });
    assert.deepEqual(byLevel.get('B1'), { total: 2, seen: 1, learned: 0 });
  });
});

describe('saved list', () => {
  const apple = word('apple', 'A2', ['food']);
  const bridge = word('bridge', 'B1', ['travel']);
  const calm = word('calm', 'B1', ['emotions', 'character']);
  const entries = [entry(bridge, 300), entry(apple, 100), entry(calm, 200)];

  it('lists newest saves first by default, or A to Z', () => {
    assert.deepEqual(
      arrangeSaved(entries, NO_FILTER).map((e) => e.word.id),
      ['bridge', 'calm', 'apple'],
    );
    assert.deepEqual(
      arrangeSaved(entries, { ...NO_FILTER, sort: 'az' }).map((e) => e.word.id),
      ['apple', 'bridge', 'calm'],
    );
  });

  it('filters by level and by category, together', () => {
    assert.deepEqual(
      arrangeSaved(entries, { ...NO_FILTER, level: 'B1' }).map((e) => e.word.id),
      ['bridge', 'calm'],
    );
    assert.deepEqual(
      arrangeSaved(entries, { ...NO_FILTER, category: 'emotions' }).map((e) => e.word.id),
      ['calm'],
    );
    assert.deepEqual(arrangeSaved(entries, { level: 'A2', category: 'travel', sort: 'date' }), []);
  });

  it('does not reorder the array it was given', () => {
    const copy = [...entries];
    arrangeSaved(entries, { ...NO_FILTER, sort: 'az' });
    assert.deepEqual(entries, copy);
  });

  it('offers only the levels and categories that are there, in their canonical order', () => {
    assert.deepEqual(savedFacets(entries, LEVELS), {
      levels: ['A2', 'B1'],
      categories: ['food', 'travel', 'emotions', 'character'],
    });
  });
});

describe('browse slugs', () => {
  it('name a category or a level, and nothing else', () => {
    assert.equal(levelSlug('B1'), 'level-b1');
    assert.deepEqual(resolveBrowseSlug('level-b1'), { kind: 'level', level: 'B1' });
    assert.equal(resolveBrowseSlug('food')?.kind, 'category');
    assert.equal(resolveBrowseSlug('level-b3'), null);
    assert.equal(resolveBrowseSlug('LEVEL-B1'), null);
    assert.equal(resolveBrowseSlug('ielts'), null);
    assert.equal(resolveBrowseSlug(undefined), null);
  });
});

describe('browsing reads', () => {
  it('list saved words with their schedules, newest save first', () => {
    const sql = memorySql();
    const clock = testClock(new Date(2026, 11, 19, 9));
    setSaved(sql, clock, 'a', true);
    clock.advance(1000);
    answer(sql, clock, { wordId: 'b', grade: 2, source: 'deck', dailyGoal: 10 });
    setSaved(sql, clock, 'b', true);
    clock.advance(1000);
    setSaved(sql, clock, 'c', true);
    setSaved(sql, clock, 'c', false);

    const saved = savedUserWords(sql);
    assert.deepEqual(
      saved.map((w) => w.wordId),
      ['b', 'a'],
    );
    assert.equal(saved[0]!.status, 'learning');
    assert.notEqual(saved[0]!.dueAt, null);
    assert.equal(saved[1]!.status, 'new');
  });

  it('map every touched word to its status', () => {
    const sql = memorySql();
    const clock = testClock(new Date(2026, 11, 19, 9));
    answer(sql, clock, { wordId: 'a', grade: 2, source: 'deck', dailyGoal: 10 });
    setStatus(sql, clock, 'b', 'learned');
    setSaved(sql, clock, 'c', true);

    const statuses = wordStatuses(sql);
    assert.equal(statuses.get('a'), 'learning');
    assert.equal(statuses.get('b'), 'learned');
    assert.equal(statuses.get('c'), 'new');
    assert.equal(statuses.has('never-seen'), false);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { answer, getDay, getUserWord, setSaved } from '@/db/progress';
import {
  applyRemoteDays,
  applyRemoteEvents,
  applyRemoteWords,
  dirtyDays,
  dirtyWords,
  markAllForUpload,
  markPushed,
  mergeWord,
  unsyncedEvents,
  unsyncedReports,
  type WireDay,
  type WireWord,
} from '@/sync/local';
import type { UserWord } from '@/types/srs';

import { memorySql, testClock } from './helpers/memorySql';

const START = new Date(2026, 2, 10, 9, 0);

function setup() {
  const sql = memorySql();
  const clock = testClock(START);
  const grade = (wordId: string, g: 0 | 1 | 2 | 3 = 2) =>
    answer(sql, clock, { wordId, grade: g, source: 'deck', dailyGoal: 10 });
  return { sql, clock, grade };
}

function wire(partial: Partial<WireWord> & { word_id: string; updated_at: number }): WireWord {
  return {
    status: 'review',
    is_saved: false,
    saved_at: null,
    box: 3,
    ease: 2.5,
    interval_days: 4,
    due_at: partial.updated_at + 4 * 86_400_000,
    reps: 3,
    lapses: 0,
    last_grade: 2,
    first_seen_at: partial.updated_at - 10 * 86_400_000,
    last_seen_at: partial.updated_at,
    ...partial,
  };
}

function local(partial: Partial<UserWord> & { wordId: string; updatedAt: number }): UserWord {
  return {
    status: 'learning',
    isSaved: false,
    savedAt: null,
    box: 1,
    ease: 2.5,
    intervalDays: 1,
    dueAt: partial.updatedAt + 86_400_000,
    reps: 1,
    lapses: 0,
    lastGrade: 2,
    firstSeenAt: partial.updatedAt,
    lastSeenAt: partial.updatedAt,
    drill: null,
    drillStep: 0,
    ...partial,
  };
}

describe('outgoing', () => {
  it('sends what changed, once', () => {
    const { sql, grade } = setup();
    grade('a');
    grade('b', 0);
    const words = dirtyWords(sql, 100);
    const days = dirtyDays(sql, 100);
    const events = unsyncedEvents(sql, 100);
    assert.deepEqual(words.map((w) => w.word_id).sort(), ['a', 'b']);
    assert.equal(days.length, 1);
    assert.equal(events.length, 2);
    assert.equal(typeof words[0]!.is_saved, 'boolean');

    markPushed(sql, { words, days, events, reports: unsyncedReports(sql, 100) });
    assert.equal(dirtyWords(sql, 100).length, 0);
    assert.equal(dirtyDays(sql, 100).length, 0);
    assert.equal(unsyncedEvents(sql, 100).length, 0);
  });

  it('keeps a row queued when it changed while the push was in flight', () => {
    const { sql, clock, grade } = setup();
    grade('a');
    const words = dirtyWords(sql, 100);
    clock.advance(60_000);
    grade('a'); // answered again before the push came back
    markPushed(sql, { words, days: [], events: [], reports: [] });
    assert.deepEqual(
      dirtyWords(sql, 100).map((w) => w.word_id),
      ['a'],
    );
  });

  it('keeps a row queued when it was saved while the push was in flight', () => {
    const { sql, clock, grade } = setup();
    grade('a');
    const words = dirtyWords(sql, 100);
    clock.advance(60_000);
    setSaved(sql, clock, 'a', true); // a save doesn't move updated_at
    markPushed(sql, { words, days: [], events: [], reports: [] });
    assert.equal(dirtyWords(sql, 100)[0]?.is_saved, true);
  });

  it('marks everything for upload after a change of user', () => {
    const { sql, grade } = setup();
    grade('a');
    markPushed(sql, {
      words: dirtyWords(sql, 100),
      days: dirtyDays(sql, 100),
      events: unsyncedEvents(sql, 100),
      reports: [],
    });
    markAllForUpload(sql);
    assert.equal(dirtyWords(sql, 100).length, 1);
    assert.equal(dirtyDays(sql, 100).length, 1);
    assert.equal(unsyncedEvents(sql, 100).length, 1);
  });
});

describe('saving', () => {
  it('does not move the schedule clock', () => {
    const { sql, clock, grade } = setup();
    grade('a');
    const before = getUserWord(sql, 'a')!.updatedAt;
    clock.advance(3_600_000);
    setSaved(sql, clock, 'a', true);
    const after = getUserWord(sql, 'a')!;
    assert.equal(after.updatedAt, before);
    assert.equal(after.savedAt, clock.now());
  });

  it('creates an unscheduled row for a word never answered', () => {
    const { sql, clock } = setup();
    setSaved(sql, clock, 'x', true);
    assert.equal(getUserWord(sql, 'x')!.updatedAt, 0);
  });
});

describe('merging a word', () => {
  it('takes the newer schedule', () => {
    const mine = local({ wordId: 'a', updatedAt: 100 });
    const { merged, localAhead } = mergeWord(mine, { ...mine, box: 3, status: 'review', updatedAt: 200 });
    assert.equal(merged.box, 3);
    assert.equal(merged.status, 'review');
    assert.equal(merged.updatedAt, 200);
    assert.equal(localAhead, false);
  });

  it('keeps a newer local schedule and stays queued', () => {
    const mine = local({ wordId: 'a', updatedAt: 300, box: 4 });
    const { merged, localAhead } = mergeWord(mine, { ...mine, box: 1, updatedAt: 200 });
    assert.equal(merged.box, 4);
    assert.equal(localAhead, true);
  });

  it('merges the saved flag by its own time, independently of the schedule', () => {
    // Saved here at 150; reviewed elsewhere later, by a device that never saw the save.
    const mine = local({ wordId: 'a', updatedAt: 100, isSaved: true, savedAt: 150 });
    const theirs: UserWord = { ...mine, box: 5, isSaved: false, savedAt: null, updatedAt: 400 };
    const { merged, localAhead } = mergeWord(mine, theirs);
    assert.equal(merged.box, 5);
    assert.equal(merged.isSaved, true);
    assert.equal(merged.savedAt, 150);
    assert.equal(localAhead, true);
  });

  it('lets a later unsave win over an earlier save', () => {
    const mine = local({ wordId: 'a', updatedAt: 100, isSaved: true, savedAt: 150 });
    const theirs: UserWord = { ...mine, isSaved: false, savedAt: 180 };
    assert.equal(mergeWord(mine, theirs).merged.isSaved, false);
  });

  it('keeps the earliest first sighting', () => {
    const mine = local({ wordId: 'a', updatedAt: 300, firstSeenAt: 50 });
    const theirs: UserWord = { ...mine, firstSeenAt: 80, updatedAt: 400 };
    assert.equal(mergeWord(mine, theirs).merged.firstSeenAt, 50);
  });
});

describe('incoming', () => {
  it('applies remote words: new ones clean, newer local ones still queued', () => {
    const { sql, clock, grade } = setup();
    grade('a');
    clock.advance(1000);
    const mineAt = getUserWord(sql, 'a')!.updatedAt;
    applyRemoteWords(sql, [
      wire({ word_id: 'a', updated_at: mineAt - 5000, box: 6 }),
      wire({ word_id: 'z', updated_at: mineAt - 5000, ease: 2.3499999046325684 }),
    ]);
    assert.notEqual(getUserWord(sql, 'a')!.box, 6, 'local is newer');
    assert.equal(getUserWord(sql, 'z')!.box, 3);
    assert.equal(getUserWord(sql, 'z')!.ease, 2.35, 'real columns come back tidied');
    assert.deepEqual(
      dirtyWords(sql, 100).map((w) => w.word_id),
      ['a'],
    );
  });

  it('merges days by the larger counts and either goal flag', () => {
    const { sql, clock } = setup();
    answer(sql, clock, { wordId: 'a', grade: 2, source: 'deck', dailyGoal: 10, elapsedMs: 5000 });
    const mine = dirtyDays(sql, 1)[0]!;
    const remote: WireDay = { ...mine, cards: 12, goal_met: true, seconds_active: 0, updated_at: mine.updated_at + 1 };
    applyRemoteDays(sql, [remote, { ...remote, day: '2026-03-01', cards: 4, goal_met: false }]);

    const merged = getDay(sql, mine.day)!;
    assert.equal(merged.cards, 12);
    assert.equal(merged.goalMet, true);
    assert.equal(merged.secondsActive, 5, 'the larger value, which is local');
    assert.equal(getDay(sql, '2026-03-01')!.cards, 4);
    // This device still knows something the server doesn't (the seconds), so its day stays queued;
    // the day that only came from the server doesn't.
    const queued = dirtyDays(sql, 10).map((d) => d.day);
    assert.deepEqual(queued, [mine.day]);
  });

  it('inserts events once, whatever the number of pulls', () => {
    const { sql } = setup();
    const event = {
      id: 'e1',
      word_id: 'a',
      grade: 2,
      source: 'deck',
      elapsed_ms: 1000,
      interval_before: 0,
      interval_after: 1,
      was_new: true,
      reviewed_at: START.getTime(),
      day: '2026-03-10',
    };
    applyRemoteEvents(sql, [event]);
    applyRemoteEvents(sql, [event]);
    assert.equal(sql.first<{ n: number }>('SELECT COUNT(*) AS n FROM review_events')?.n, 1);
    assert.equal(unsyncedEvents(sql, 10).length, 0, 'pulled events are already on the server');
  });
});

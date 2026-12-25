import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MINUTE_MS } from '@/lib/date';
import { migrate, MIGRATIONS, schemaVersion } from '@/db/migrations';
import {
  answer,
  type AnswerInput,
  countDue,
  dueWordIds,
  getDay,
  getKv,
  getUserWord,
  goalDays,
  importLegacyAnswers,
  listDays,
  nextDueAt,
  recordStoryTap,
  resetProgress,
  retention,
  savedWords,
  seenWordIds,
  setKv,
  setSaved,
  setStatus,
  statusCounts,
  strugglingWordIds,
  totals,
  undoAnswer,
  undoStatus,
} from '@/db/progress';
import type { Sql } from '@/db/sql';
import type { Grade } from '@/types/srs';

import { blankMemorySql, memorySql, testClock } from './helpers/memorySql';

const START = new Date(2026, 2, 10, 9, 0); // Tuesday 10 March 2026, 09:00 local
const TODAY = '2026-03-10';
const TOMORROW_MIDNIGHT = new Date(2026, 2, 11).getTime();

function setup() {
  const sql = memorySql();
  const clock = testClock(START);
  const grade = (wordId: string, g: Grade, extra: Partial<AnswerInput> = {}) =>
    answer(sql, clock, { wordId, grade: g, source: 'deck', dailyGoal: 10, ...extra });
  return { sql, clock, grade };
}

const count = (sql: Sql, table: string) =>
  sql.first<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)?.n ?? 0;

/** Rows as plain objects (node:sqlite hands back null-prototype ones). */
const rows = <T extends object>(sql: Sql, query: string) => sql.all<T>(query).map((r) => ({ ...r }));

describe('migrations', () => {
  it('bring a new database to the latest version, and running again changes nothing', () => {
    const sql = memorySql();
    assert.equal(schemaVersion(sql), MIGRATIONS.length);
    migrate(sql);
    assert.equal(schemaVersion(sql), MIGRATIONS.length);
  });

  it('move words missed under the old ten-minute rule into the ten-day drill', () => {
    const sql = blankMemorySql();
    sql.exec(MIGRATIONS[0]!);
    sql.exec('PRAGMA user_version = 1');
    const insert = (wordId: string, lastGrade: number, intervalDays: number) =>
      sql.run(
        `INSERT INTO user_words (word_id, status, box, ease, interval_days, due_at, reps, lapses, last_grade, updated_at)
         VALUES (?, 'learning', 0, 2.3, ?, 1000, 1, 1, ?, 1000)`,
        [wordId, intervalDays, lastGrade],
      );
    insert('missed', 0, 0);
    insert('tapped', 0, 2); // a story tap keeps the interval it had
    insert('known', 2, 1);

    migrate(sql);
    assert.equal(schemaVersion(sql), MIGRATIONS.length);
    const drill = (id: string) => {
      const w = getUserWord(sql, id)!;
      return [w.drill, w.drillStep, w.dueAt];
    };
    assert.deepEqual(drill('missed'), ['unknown', 0, 1000], 'still due when it was, now in the drill');
    assert.deepEqual(drill('tapped'), [null, 0, 1000]);
    assert.deepEqual(drill('known'), [null, 0, 1000]);
  });
});

describe('answer', () => {
  it('schedules a new word, logs the event and counts the day', () => {
    const { sql, grade } = setup();
    const r = grade('habit', 2, { elapsedMs: 4200 });

    assert.equal(r.word.status, 'learning');
    assert.equal(r.word.box, 1);
    assert.equal(r.word.dueAt, TOMORROW_MIDNIGHT);
    assert.equal(r.word.firstSeenAt, START.getTime());
    assert.deepEqual(getUserWord(sql, 'habit'), r.word);

    assert.deepEqual(r.day, {
      day: TODAY,
      cards: 1,
      newLearned: 1,
      reviewed: 0,
      correct: 0,
      goal: 10,
      goalMet: false,
      secondsActive: 4,
    });
    assert.deepEqual(getDay(sql, TODAY), r.day);

    assert.deepEqual(
      rows(sql, 'SELECT grade, source, was_new, interval_before, interval_after, elapsed_ms, day FROM review_events'),
      [
        {
          grade: 2,
          source: 'deck',
          was_new: 1,
          interval_before: 0,
          interval_after: 1,
          elapsed_ms: 4200,
          day: TODAY,
        },
      ],
    );
  });

  it('counts a card once per word per day, however often it comes back', () => {
    const { clock, grade } = setup();
    grade('habit', 0);
    clock.advance(10 * MINUTE_MS);
    const r = grade('habit', 2);
    assert.equal(r.day.cards, 1);
    assert.equal(r.day.newLearned, 1);
    assert.equal(r.day.reviewed, 1);
    assert.equal(r.day.correct, 1);
  });

  it('meets the goal once, on the answer that reaches it', () => {
    const { sql, grade } = setup();
    const met = ['a', 'b', 'c', 'd'].map((id) => grade(id, 2, { dailyGoal: 3 }).goalJustMet);
    assert.deepEqual(met, [false, false, true, false]);
    assert.equal(getDay(sql, TODAY)?.goalMet, true);
    assert.deepEqual(goalDays(sql), [TODAY]);
  });

  it('rolls over to a new day at local midnight', () => {
    const { sql, clock, grade } = setup();
    clock.set(new Date(2026, 2, 10, 23, 59));
    grade('a', 2);
    clock.set(new Date(2026, 2, 11, 0, 1));
    grade('b', 2);
    assert.deepEqual(
      listDays(sql, '2026-03-01', '2026-03-31').map((d) => [d.day, d.cards]),
      [
        ['2026-03-10', 1],
        ['2026-03-11', 1],
      ],
    );
  });

  it('counts at most a minute of screen time per card', () => {
    const { grade } = setup();
    assert.equal(grade('a', 2, { elapsedMs: 5 * MINUTE_MS }).day.secondsActive, 60);
  });

  it('keeps placement answers out of the daily counters', () => {
    const { sql, grade } = setup();
    const r = grade('a', 2, { source: 'placement' });
    assert.equal(r.word.box, 1);
    assert.equal(r.goalJustMet, false);
    assert.equal(getDay(sql, TODAY), null);
  });
});

describe('undoAnswer', () => {
  it('takes a first answer back completely', () => {
    const { sql, clock, grade } = setup();
    const r = grade('habit', 0);
    clock.advance(2000);
    undoAnswer(sql, clock, r.undo);

    const w = getUserWord(sql, 'habit');
    assert.equal(w?.status, 'new');
    assert.equal(w?.reps, 0);
    assert.equal(w?.updatedAt, clock.now(), 'written as a fresh change so it wins a later sync');
    assert.equal(getDay(sql, TODAY)?.cards, 0);
    assert.equal(count(sql, 'review_events'), 0);
    assert.deepEqual(strugglingWordIds(sql), []);
    assert.equal(seenWordIds(sql).size, 0);
  });

  it('restores a reviewed word exactly as it was', () => {
    const { sql, clock, grade } = setup();
    grade('habit', 2);
    clock.set(new Date(2026, 2, 11, 9));
    const before = getUserWord(sql, 'habit')!;
    const r = grade('habit', 0);
    clock.advance(1000);
    undoAnswer(sql, clock, r.undo);
    assert.deepEqual(getUserWord(sql, 'habit'), { ...before, updatedAt: clock.now() });
    assert.equal(count(sql, 'review_events'), 1);
  });

  it('un-meets the goal when the undone card was the one that met it', () => {
    const { sql, clock, grade } = setup();
    grade('a', 2, { dailyGoal: 2 });
    const r = grade('b', 2, { dailyGoal: 2 });
    assert.equal(r.goalJustMet, true);
    undoAnswer(sql, clock, r.undo);
    assert.equal(getDay(sql, TODAY)?.goalMet, false);
    assert.deepEqual(goalDays(sql), []);
  });
});

describe('due words', () => {
  it('a missed word is not due again today, but tomorrow, the first day of its drill', () => {
    const { sql, clock, grade } = setup();
    grade('a', 0);
    const now = clock.now();
    assert.deepEqual(dueWordIds(sql, now + 10 * MINUTE_MS), []);
    assert.deepEqual(dueWordIds(sql, TOMORROW_MIDNIGHT), ['a']);
    assert.equal(countDue(sql, TOMORROW_MIDNIGHT), 1);
    assert.equal(nextDueAt(sql, now), TOMORROW_MIDNIGHT);
    assert.deepEqual([getUserWord(sql, 'a')?.drill, getUserWord(sql, 'a')?.drillStep], ['unknown', 0]);
  });

  it('come earliest first', () => {
    const { sql, grade } = setup();
    grade('later', 3); // two or three days on
    grade('soon', 0); // tomorrow
    assert.deepEqual(dueWordIds(sql, TOMORROW_MIDNIGHT + 30 * 24 * 60 * MINUTE_MS), ['soon', 'later']);
  });

  it('never include suspended or learned words', () => {
    const { sql, clock, grade } = setup();
    grade('a', 0);
    grade('b', 0);
    setStatus(sql, clock, 'a', 'suspend');
    setStatus(sql, clock, 'b', 'learned');
    const far = TOMORROW_MIDNIGHT + 365 * 24 * 60 * MINUTE_MS;
    assert.deepEqual(dueWordIds(sql, far), []);
    setStatus(sql, clock, 'a', 'resume');
    assert.deepEqual(dueWordIds(sql, far), ['a']);
    assert.equal(getUserWord(sql, 'a')?.status, 'learning');
  });
});

describe('undoStatus', () => {
  it('puts a word marked learned back in its drill, on the same day', () => {
    const { sql, clock, grade } = setup();
    grade('a', 0);
    clock.set(TOMORROW_MIDNIGHT + 9 * 60 * MINUTE_MS);
    grade('a', 2, { source: 'review' }); // the drill's second day
    const before = getUserWord(sql, 'a')!;
    assert.deepEqual([before.drill, before.drillStep], ['unknown', 1]);

    const undo = setStatus(sql, clock, 'a', 'learned');
    assert.equal(getUserWord(sql, 'a')?.status, 'learned');
    assert.equal(getUserWord(sql, 'a')?.drill, null, '"Öğrendim" ends the drill');
    clock.advance(1000);
    undoStatus(sql, clock, undo);
    assert.deepEqual(getUserWord(sql, 'a'), { ...before, updatedAt: clock.now() });
    assert.deepEqual(dueWordIds(sql, before.dueAt!), ['a']);
  });

  it('leaves a word that had no row as a new word', () => {
    const { sql, clock } = setup();
    const undo = setStatus(sql, clock, 'fresh', 'learned');
    assert.equal(undo.before, null);
    assert.equal(statusCounts(sql).learned, 1);
    undoStatus(sql, clock, undo);
    assert.equal(getUserWord(sql, 'fresh')?.status, 'new');
    assert.equal(statusCounts(sql).learned, 0);
  });
});

describe('the story pool', () => {
  it('holds words whose last answer was a miss, hardest first', () => {
    const { sql, clock, grade } = setup();
    grade('one-lapse', 0);
    grade('two-lapses', 0);
    clock.advance(10 * MINUTE_MS);
    grade('two-lapses', 0);
    grade('known', 2);
    assert.deepEqual(strugglingWordIds(sql), ['two-lapses', 'one-lapse']);
  });

  it('keeps a missed word for the whole of its drill, and lets it go after', () => {
    const { sql, clock, grade } = setup();
    grade('a', 0);
    const asked: string[] = [];
    // Answer it right on each of its days.
    for (let i = 0; i < 10 && getUserWord(sql, 'a')!.drill !== null; i++) {
      assert.deepEqual(strugglingWordIds(sql), ['a'], `still in the list before answer ${i + 1}`);
      clock.set(getUserWord(sql, 'a')!.dueAt! + 9 * 60 * MINUTE_MS);
      asked.push(new Date(clock.now()).toDateString());
      grade('a', 2);
    }
    assert.equal(asked.length, 5, 'five times in ten days');
    assert.deepEqual(strugglingWordIds(sql), []);
  });

  it('lets a story-tapped word go once it is answered correctly', () => {
    const { sql, clock, grade } = setup();
    grade('a', 2);
    recordStoryTap(sql, clock, 'story-1', 'a');
    assert.deepEqual(strugglingWordIds(sql), ['a']);
    grade('a', 2);
    assert.deepEqual(strugglingWordIds(sql), []);
  });
});

describe('story taps', () => {
  it('count the first tap per story as a soft miss', () => {
    const { sql, clock, grade } = setup();
    grade('a', 2); // box 1
    clock.advance(MINUTE_MS);

    assert.equal(recordStoryTap(sql, clock, 'story-1', 'a'), true);
    const w = getUserWord(sql, 'a')!;
    assert.equal(w.box, 0);
    assert.equal(w.lastGrade, 0);
    assert.equal(w.lapses, 0, 'reading is not a test');
    assert.deepEqual(strugglingWordIds(sql), ['a']);

    assert.equal(recordStoryTap(sql, clock, 'story-1', 'a'), false, 'same story, second tap');
    assert.equal(recordStoryTap(sql, clock, 'story-2', 'a'), true, 'a different story counts again');

    assert.equal(count(sql, "review_events WHERE source = 'story_tap'"), 2);
    assert.equal(getDay(sql, TODAY)?.cards, 1, 'taps are not cards');
  });

  it('ignore words the learner has never answered', () => {
    const { sql, clock } = setup();
    assert.equal(recordStoryTap(sql, clock, 'story-1', 'never-seen'), false);
    assert.equal(getUserWord(sql, 'never-seen'), null);
  });
});

describe('saved words', () => {
  it('stay new until answered, newest save first', () => {
    const { sql, clock } = setup();
    setSaved(sql, clock, 'a', true);
    clock.advance(1000);
    setSaved(sql, clock, 'b', true);
    assert.deepEqual(
      savedWords(sql).map((w) => w.wordId),
      ['b', 'a'],
    );
    assert.equal(getUserWord(sql, 'a')?.status, 'new');
    assert.equal(seenWordIds(sql).size, 0);

    setSaved(sql, clock, 'a', false);
    assert.deepEqual(
      savedWords(sql).map((w) => w.wordId),
      ['b'],
    );
  });

  it('stay saved when answered', () => {
    const { sql, clock, grade } = setup();
    setSaved(sql, clock, 'a', true);
    grade('a', 0);
    assert.equal(getUserWord(sql, 'a')?.isSaved, true);
  });
});

describe('statistics', () => {
  it('count words by status', () => {
    const { sql, clock, grade } = setup();
    grade('a', 2);
    grade('b', 0);
    setSaved(sql, clock, 'c', true);
    assert.deepEqual(statusCounts(sql), { new: 1, learning: 2, review: 0, learned: 0, suspended: 0 });
  });

  it('measure retention on words seen before, ignoring first sightings and taps', () => {
    const { sql, clock, grade } = setup();
    grade('a', 2, { elapsedMs: 3000 });
    grade('b', 2, { elapsedMs: 3000 });
    clock.set(new Date(2026, 2, 11, 9));
    grade('a', 2, { elapsedMs: 3000 });
    grade('b', 0, { elapsedMs: 3000 });
    recordStoryTap(sql, clock, 'story-1', 'a');

    assert.deepEqual(retention(sql, 0), { reviews: 2, correct: 1 });
    assert.deepEqual(totals(sql), { answers: 4, days: 2, seconds: 12 });
  });
});

describe('importLegacyAnswers', () => {
  it('turns old answers into schedules without inventing history', () => {
    const { sql, clock } = setup();
    assert.equal(importLegacyAnswers(sql, clock, { habit: 'known', borrow: 'unknown' }), 2);

    const habit = getUserWord(sql, 'habit')!;
    assert.equal(habit.status, 'learning');
    assert.equal(habit.box, 1);
    assert.equal(habit.dueAt, TOMORROW_MIDNIGHT);

    const borrow = getUserWord(sql, 'borrow')!;
    assert.equal(borrow.lapses, 1);
    assert.equal(borrow.drill, 'unknown');
    assert.equal(borrow.dueAt, TOMORROW_MIDNIGHT);
    assert.deepEqual(strugglingWordIds(sql), ['borrow']);

    assert.equal(count(sql, 'review_events'), 0);
    assert.equal(count(sql, 'daily_stats'), 0);
  });

  it('never overwrites progress already in the database', () => {
    const { sql, clock, grade } = setup();
    grade('habit', 0);
    assert.equal(importLegacyAnswers(sql, clock, { habit: 'known' }), 0);
    assert.equal(getUserWord(sql, 'habit')?.lapses, 1);
  });
});

describe('kv and reset', () => {
  it('kv keeps the last value; reset clears every trace', () => {
    const { sql, clock, grade } = setup();
    setKv(sql, 'x', '1');
    setKv(sql, 'x', '2');
    assert.equal(getKv(sql, 'x'), '2');

    grade('a', 0);
    recordStoryTap(sql, clock, 'story-1', 'a');
    resetProgress(sql);

    for (const table of ['user_words', 'review_events', 'daily_stats', 'story_taps', 'word_reports', 'kv']) {
      assert.equal(count(sql, table), 0, table);
    }
    assert.equal(getKv(sql, 'x'), null);
  });
});

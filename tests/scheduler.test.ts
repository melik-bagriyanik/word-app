import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addDays, dayKey, startOfDay } from '@/lib/date';
import {
  DRILLS,
  drillLength,
  EASE_MAX,
  EASE_MIN,
  isLeech,
  LADDER,
  markLearned,
  NEW_STATE,
  resume,
  schedule,
  storyTap,
  suspend,
} from '@/srs/scheduler';
import type { Grade, SrsState } from '@/types/srs';

/** No jitter: 0.5 maps to a factor of exactly 1.0. */
const flat = () => 0.5;

const day = (d: number, h = 9) => new Date(2026, 2, d, h, 0).getTime();
const midnight = (d: number) => new Date(2026, 2, d).getTime();

/** Answers `grade` on each given day-of-March in turn, starting from a fresh word. */
function run(steps: [number, Grade][], start: SrsState = NEW_STATE): SrsState[] {
  const out: SrsState[] = [];
  let s = start;
  for (const [d, grade] of steps) {
    s = schedule(s, grade, day(d), flat);
    out.push(s);
  }
  return out;
}

/** The day of March each state is due on. */
const dueDays = (states: SrsState[]) => states.map((s) => new Date(s.dueAt!).getDate());

describe('schedule — the ladder', () => {
  it('walks a fresh word up the ladder as written when every answer is good', () => {
    let s = NEW_STATE;
    let now = day(1);
    const intervals: number[] = [];
    for (let i = 0; i < 7; i++) {
      s = schedule(s, 2, now, flat);
      intervals.push(s.intervalDays);
      now = s.dueAt!; // answer exactly when due
    }
    assert.deepEqual(intervals, [1, 2, 4, 8, 16, 35, 90]);
    assert.equal(s.box, 7);
    assert.equal(s.reps, 7);
    assert.equal(s.drill, null);
  });

  it('stays at the top box once there', () => {
    let s: SrsState = { ...NEW_STATE, box: 7, status: 'learned', reps: 7 };
    s = schedule(s, 2, day(1), flat);
    assert.equal(s.box, 7);
    assert.equal(s.intervalDays, 90);
  });

  it('puts the due date on a local midnight, whole days ahead', () => {
    // Answered at 23:50: due tomorrow at 00:00, not ten minutes later and not 47 hours later.
    const late = new Date(2026, 2, 10, 23, 50).getTime();
    const s = schedule(NEW_STATE, 2, late, flat);
    assert.equal(s.dueAt, new Date(2026, 2, 11).getTime());
    assert.equal(dayKey(s.dueAt!), '2026-03-11');
  });

  it('easy skips a box and stretches the interval', () => {
    const s = schedule({ ...NEW_STATE, box: 2, reps: 2, ease: 2.2, status: 'learning' }, 3, day(1), flat);
    assert.equal(s.box, 4);
    assert.equal(s.ease, 2.35);
    // 8 × 2.35/2.5 × 1.3 = 9.776 → 10 days
    assert.equal(s.intervalDays, 10);
  });
});

describe('schedule — the ten-day drill after "Bilmiyorum"', () => {
  it('is not back ten minutes later but tomorrow, the first of its days', () => {
    const s = schedule(NEW_STATE, 0, day(1), flat);
    assert.equal(s.status, 'learning');
    assert.equal(s.drill, 'unknown');
    assert.equal(s.drillStep, 0);
    assert.equal(s.intervalDays, 1);
    assert.equal(s.dueAt, midnight(2));
    assert.equal(s.lapses, 1);
    assert.equal(s.lastGrade, 0);
  });

  it('asks on days 1, 2, 4, 7 and 10 after the miss, then goes back to the ladder', () => {
    const states = run([
      [1, 0],
      [2, 2],
      [3, 2],
      [5, 2],
      [8, 2],
      [11, 2],
    ]);
    // Missed on the 1st: asked on the 2nd, 3rd, 5th, 8th and 11th.
    assert.deepEqual(dueDays(states.slice(0, 5)), [2, 3, 5, 8, 11]);
    assert.deepEqual(
      states.slice(0, 5).map((s) => [s.drill, s.drillStep, s.status]),
      [
        ['unknown', 0, 'learning'],
        ['unknown', 1, 'learning'],
        ['unknown', 2, 'learning'],
        ['unknown', 3, 'learning'],
        ['unknown', 4, 'learning'],
      ],
    );

    // After the 11th it is on the ladder, at box 3: 4 × 2.3/2.5 = 3.68 → 4 days.
    const out = states[5]!;
    assert.equal(out.drill, null);
    assert.equal(out.drillStep, 0);
    assert.equal(out.box, 3);
    assert.equal(out.intervalDays, 4);
    assert.equal(out.status, 'review');
    assert.equal(dayKey(out.dueAt!), '2026-03-15');
  });

  it('keeps climbing the ladder after the drill, with the ease the miss cost', () => {
    let s = run([
      [1, 0],
      [2, 2],
      [3, 2],
      [5, 2],
      [8, 2],
      [11, 2],
    ]).at(-1)!;
    assert.equal(s.ease, 2.3);
    const intervals: number[] = [];
    for (let i = 0; i < 3; i++) {
      s = schedule(s, 2, s.dueAt!, flat);
      intervals.push(s.intervalDays);
    }
    // Boxes 4, 5, 6: LADDER × 2.3 / 2.5, rounded to whole days.
    assert.deepEqual(intervals, [7, 15, 32]);
  });

  it('"Çok kolay" skips one of the days, but the drill still runs to its end', () => {
    const states = run([
      [1, 0],
      [2, 3],
      [5, 3],
      [11, 3],
    ]);
    // Asked on the 2nd, then the 5th (day 4 of the drill), then the 11th (day 10).
    assert.deepEqual(dueDays(states.slice(0, 3)), [2, 5, 11]);
    assert.equal(states[2]!.drill, 'unknown');
    const out = states[3]!;
    assert.equal(out.drill, null);
    assert.equal(out.box, 4); // box 3, one more for "Çok kolay"
  });

  it('"Zor" holds the step: the same gap once more', () => {
    const states = run([
      [1, 0],
      [2, 2], // → step 1, due the 3rd
      [3, 2], // → step 2, due the 5th (a two-day gap)
      [5, 1], // hard: step 2 again, another two days
      [7, 2], // → step 3, three days
    ]);
    assert.deepEqual(
      states.slice(2).map((s) => [s.drillStep, s.intervalDays]),
      [
        [2, 2],
        [2, 2],
        [3, 3],
      ],
    );
    assert.equal(states[3]!.ease, 2.15);
  });

  it('a miss inside the drill starts it over', () => {
    const [, , again] = run([
      [1, 0],
      [2, 2],
      [3, 0],
    ]);
    assert.equal(again!.drill, 'unknown');
    assert.equal(again!.drillStep, 0);
    assert.equal(again!.dueAt, midnight(4));
    assert.equal(again!.lapses, 2);
  });

  it('treats an answer before the drill’s next day as practice', () => {
    const missed = schedule(NEW_STATE, 0, day(1, 9), flat);
    // The same evening, from Bilmediklerim: right every time.
    let s = missed;
    for (let i = 0; i < 5; i++) {
      s = schedule(s, 2, day(1, 20), flat);
    }
    assert.equal(s.drillStep, 0);
    assert.equal(s.dueAt, missed.dueAt);
    assert.equal(s.ease, missed.ease);
    assert.equal(s.reps, 6);
    assert.equal(s.lastGrade, 2);
  });
});

describe('schedule — the five-day drill after "Zor"', () => {
  it('asks on days 1, 3 and 5 after the answer, then goes back to the ladder', () => {
    const start: SrsState = { ...NEW_STATE, box: 4, reps: 4, status: 'review', intervalDays: 8, dueAt: day(1) };
    const states = run(
      [
        [1, 1],
        [2, 2],
        [4, 2],
        [6, 2],
      ],
      start,
    );
    assert.deepEqual(dueDays(states.slice(0, 3)), [2, 4, 6]);
    assert.deepEqual(
      states.slice(0, 3).map((s) => [s.drill, s.drillStep, s.box]),
      [
        ['hard', 0, 4],
        ['hard', 1, 4],
        ['hard', 2, 4],
      ],
    );
    assert.equal(states[0]!.ease, 2.35);
    assert.equal(states[0]!.status, 'learning');
    // Its own box 4 is above the drill's exit box: 8 × 2.35/2.5 = 7.52 → 8 days.
    const out = states[3]!;
    assert.deepEqual([out.drill, out.box, out.intervalDays, out.status], [null, 4, 8, 'review']);
  });

  it('a hard word stays in its drill until it is known on the last day', () => {
    const states = run([
      [1, 1],
      [2, 2],
      [4, 2],
      [6, 1], // still hard on the last day: two more days
      [8, 2],
    ]);
    assert.deepEqual(
      states.slice(3).map((s) => [s.drill, s.drillStep]),
      [
        ['hard', 2],
        [null, 0],
      ],
    );
  });

  it('a miss turns a hard word’s drill into the ten-day one', () => {
    const [, missed] = run([
      [1, 1],
      [2, 0],
    ]);
    assert.equal(missed!.drill, 'unknown');
    assert.equal(missed!.drillStep, 0);
  });

  it('the drills are the ones the learner was promised', () => {
    assert.deepEqual(DRILLS, { unknown: [1, 2, 4, 7, 10], hard: [1, 3, 5] });
    assert.equal(drillLength('unknown'), 10);
    assert.equal(drillLength('hard'), 5);
  });
});

describe('schedule — lapses', () => {
  it('drops a failed word two boxes, not to zero', () => {
    const s = schedule({ ...NEW_STATE, box: 5, status: 'learned', reps: 5 }, 0, day(1), flat);
    assert.equal(s.box, 3);
    assert.equal(s.status, 'learning');
    assert.equal(s.lapses, 1);
    assert.equal(s.reps, 6);
    assert.equal(s.lastGrade, 0);
  });

  it('never goes below box 0', () => {
    const s = schedule({ ...NEW_STATE, box: 1, reps: 1, status: 'learning' }, 0, day(1), flat);
    assert.equal(s.box, 0);
  });

  it('flags a leech at eight lapses', () => {
    let s = NEW_STATE;
    for (let i = 0; i < 8; i++) {
      s = schedule(s, 0, day(1 + i), flat);
    }
    assert.equal(s.lapses, 8);
    assert.equal(isLeech(s), true);
    assert.equal(isLeech({ lapses: 7 }), false);
  });
});

describe('schedule — ease', () => {
  it('clamps at 1.3 however often a word is failed', () => {
    let s = NEW_STATE;
    for (let i = 0; i < 20; i++) {
      s = schedule(s, 0, day(1), flat);
    }
    assert.equal(s.ease, EASE_MIN);
  });

  it('clamps at 2.5 however often a word is easy', () => {
    let s = { ...NEW_STATE, ease: 2.0 };
    for (let i = 0; i < 10; i++) {
      s = schedule(s, 3, day(1), flat);
    }
    assert.equal(s.ease, EASE_MAX);
  });
});

describe('schedule — status', () => {
  it('learning below box 3, review from 3, learned from 5 with few lapses', () => {
    const statuses = run([
      [1, 2],
      [2, 2],
      [4, 2],
      [8, 2],
      [16, 2],
    ]).map((s) => s.status);
    assert.deepEqual(statuses, ['learning', 'learning', 'review', 'review', 'learned']);
  });

  it('a word with three lapses stays in review even at box 5', () => {
    const s = schedule({ ...NEW_STATE, box: 4, lapses: 3, reps: 9, status: 'review' }, 2, day(1), flat);
    assert.equal(s.box, 5);
    assert.equal(s.status, 'review');
  });
});

describe('schedule — jitter', () => {
  it('spreads intervals by ±10% and no more', () => {
    const at5: SrsState = { ...NEW_STATE, box: 5, reps: 5, status: 'learned' };
    const low = schedule(at5, 2, day(1), () => 0).intervalDays; // 35 × 0.9 = 31.5
    const high = schedule(at5, 2, day(1), () => 0.999999).intervalDays; // ≈ 38.5
    assert.equal(low, 32);
    assert.equal(high, 38);
  });

  it('leaves the drills’ days alone', () => {
    const a = schedule(NEW_STATE, 0, day(1), () => 0);
    const b = schedule(NEW_STATE, 0, day(1), () => 0.999999);
    assert.equal(a.dueAt, b.dueAt);
  });
});

describe('storyTap', () => {
  it('is a failed recall at reduced weight', () => {
    const before: SrsState = {
      ...NEW_STATE,
      box: 5,
      ease: 2.5,
      reps: 5,
      status: 'learned',
      intervalDays: 16,
      dueAt: addDays(startOfDay(day(1)), 16),
      lastGrade: 2,
    };
    const s = storyTap(before, day(1));
    assert.equal(s.box, 4);
    assert.equal(s.ease, 2.45);
    assert.equal(s.status, 'review');
    assert.equal(s.lapses, 0);
    assert.equal(s.dueAt, addDays(startOfDay(day(1)), 1));
    assert.equal(s.lastGrade, 0);
  });

  it('never pushes a due date later', () => {
    const dueToday: SrsState = { ...NEW_STATE, box: 1, reps: 1, status: 'learning', dueAt: day(1) };
    assert.equal(storyTap(dueToday, day(1)).dueAt, day(1));
  });

  it('keeps a drill where it is', () => {
    const drilled = run([
      [1, 0],
      [2, 2],
      [3, 2],
    ]).at(-1)!;
    const s = storyTap(drilled, day(4));
    assert.deepEqual([s.drill, s.drillStep, s.status], ['unknown', 2, 'learning']);
    assert.equal(s.dueAt, midnight(5));
  });

  it('leaves unseen and suspended words alone', () => {
    assert.equal(storyTap(NEW_STATE, day(1)), NEW_STATE);
    const suspended = { ...NEW_STATE, status: 'suspended' as const, reps: 3, box: 2 };
    assert.equal(storyTap(suspended, day(1)), suspended);
  });
});

describe('suspend / resume / markLearned', () => {
  it('resume puts a word back where the ladder says', () => {
    const s = { ...NEW_STATE, box: 3, reps: 3, status: 'review' as const };
    assert.equal(suspend(s).status, 'suspended');
    assert.equal(resume(suspend(s)).status, 'review');
    assert.equal(resume(suspend(NEW_STATE)).status, 'new');
  });

  it('resume puts a drilled word back in its drill', () => {
    const drilled = schedule({ ...NEW_STATE, box: 4, reps: 4, status: 'review' }, 0, day(1), flat);
    const back = resume(suspend(drilled));
    assert.deepEqual([back.status, back.drill], ['learning', 'unknown']);
  });

  it('"Öğrendim" by hand ends a drill', () => {
    const drilled = schedule(NEW_STATE, 0, day(1), flat);
    const s = markLearned(drilled);
    assert.deepEqual([s.status, s.drill, s.drillStep], ['learned', null, 0]);
  });

  it('the ladder constant is the plan’s', () => {
    assert.deepEqual([...LADDER], [0, 1, 2, 4, 8, 16, 35, 90]);
  });
});

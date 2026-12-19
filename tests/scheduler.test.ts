import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { addDays, dayKey, MINUTE_MS, startOfDay } from '@/lib/date';
import {
  EASE_MAX,
  EASE_MIN,
  isLeech,
  LADDER,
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
});

describe('schedule — the day-8 curve from the plan', () => {
  it('unknown on day 1, then good on days 2, 4 and 8', () => {
    const [d1, d2, d4, d8] = run([
      [1, 0],
      [2, 2],
      [4, 2],
      [8, 2],
    ]);

    // Day 1: unknown → box 0, back in ten minutes, same session.
    assert.equal(d1!.box, 0);
    assert.equal(d1!.status, 'learning');
    assert.equal(d1!.dueAt, day(1) + 10 * MINUTE_MS);
    assert.equal(d1!.lapses, 1);

    // Day 2 → +1 day, day 4 → +2 days, day 8 → +4 days: the doubling curve.
    assert.deepEqual(
      [d2, d4, d8].map((s) => [s!.box, s!.intervalDays]),
      [
        [1, 1],
        [2, 2],
        [3, 4],
      ],
    );
    assert.equal(dayKey(d8!.dueAt!), '2026-03-12');
    assert.equal(d8!.status, 'review');
  });

  it('keeps doubling after the lapse, slightly shortened by the lower ease', () => {
    let s = schedule(NEW_STATE, 0, day(1), flat);
    assert.equal(s.ease, 2.3);
    const intervals: number[] = [];
    let now = day(2);
    for (let i = 0; i < 7; i++) {
      s = schedule(s, 2, now, flat);
      intervals.push(s.intervalDays);
      now = s.dueAt!;
    }
    // LADDER × 2.3 / 2.5, rounded to whole days.
    assert.deepEqual(intervals, [1, 2, 4, 7, 15, 32, 83]);
  });
});

describe('schedule — lapses', () => {
  it('drops a failed word two boxes, not to zero', () => {
    const s = schedule({ ...NEW_STATE, box: 5, status: 'learned', reps: 5 }, 0, day(1), flat);
    assert.equal(s.box, 3);
    assert.equal(s.status, 'learning');
    assert.equal(s.intervalDays, 0);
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

  it('hard holds the box and shortens the interval', () => {
    const at4: SrsState = { ...NEW_STATE, box: 4, reps: 4, status: 'review' };
    const s = schedule(at4, 1, day(1), flat);
    assert.equal(s.box, 4);
    assert.equal(s.ease, 2.35);
    // 8 × 2.35/2.5 × 0.6 = 4.512 → 5 days
    assert.equal(s.intervalDays, 5);
  });

  it('hard on box 0 still waits at least a day', () => {
    const s = schedule({ ...NEW_STATE, reps: 1, status: 'learning' }, 1, day(1), flat);
    assert.equal(s.intervalDays, 1);
  });

  it('easy skips a box and stretches the interval', () => {
    const s = schedule({ ...NEW_STATE, box: 2, reps: 2, ease: 2.2, status: 'learning' }, 3, day(1), flat);
    assert.equal(s.box, 4);
    assert.equal(s.ease, 2.35);
    // 8 × 2.35/2.5 × 1.3 = 9.776 → 10 days
    assert.equal(s.intervalDays, 10);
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

  it('leaves unseen and suspended words alone', () => {
    assert.equal(storyTap(NEW_STATE, day(1)), NEW_STATE);
    const suspended = { ...NEW_STATE, status: 'suspended' as const, reps: 3, box: 2 };
    assert.equal(storyTap(suspended, day(1)), suspended);
  });
});

describe('suspend / resume', () => {
  it('resume puts a word back where the ladder says', () => {
    const s = { ...NEW_STATE, box: 3, reps: 3, status: 'review' as const };
    assert.equal(suspend(s).status, 'suspended');
    assert.equal(resume(suspend(s)).status, 'review');
    assert.equal(resume(suspend(NEW_STATE)).status, 'new');
  });

  it('the ladder constant is the plan’s', () => {
    assert.deepEqual([...LADDER], [0, 1, 2, 4, 8, 16, 35, 90]);
  });
});

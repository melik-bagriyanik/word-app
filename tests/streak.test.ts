import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { shiftDay } from '@/lib/date';
import { computeStreak } from '@/srs/streak';

const TODAY = '2026-03-20';

/** Day keys `n` days before today, for each n given. */
const ago = (...ns: number[]) => ns.map((n) => shiftDay(TODAY, -n));

describe('computeStreak', () => {
  it('is zero with no history', () => {
    assert.deepEqual(computeStreak([], TODAY), { current: 0, best: 0, todayMet: false });
  });

  it('counts consecutive goal days ending today', () => {
    const s = computeStreak(ago(0, 1, 2, 3), TODAY);
    assert.deepEqual(s, { current: 4, best: 4, todayMet: true });
  });

  it('keeps the streak alive while today is still open', () => {
    const s = computeStreak(ago(1, 2, 3), TODAY);
    assert.equal(s.current, 3);
    assert.equal(s.todayMet, false);
  });

  it('bridges one missed day per month with the silent freeze', () => {
    // Met on 20, 19, 17, 16 — the 18th was missed and is frozen.
    const s = computeStreak(ago(0, 1, 3, 4), TODAY);
    assert.equal(s.current, 4);
  });

  it('breaks on the second miss in the same month', () => {
    // Misses on the 15th and the 18th, both in March. The 15th, coming first,
    // takes the month's freeze; the 18th then breaks the run, as it would have
    // on the day.
    const s = computeStreak(ago(0, 1, 3, 4, 6, 7), TODAY);
    assert.equal(s.current, 2);
    assert.equal(s.best, 4);
  });

  it('allows one freeze in each month', () => {
    // A miss on 27 February and another on 5 March: different months, both bridged.
    const days = ['2026-02-25', '2026-02-26', '2026-02-28', '2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04', '2026-03-06'];
    const s = computeStreak(days, '2026-03-06');
    assert.equal(s.current, 8);
  });

  it('never bridges a gap of two days', () => {
    const s = computeStreak(ago(0, 3, 4, 5), TODAY);
    assert.equal(s.current, 1);
    assert.equal(s.best, 3);
  });

  it('survives yesterday’s miss if the freeze is unused, until today ends', () => {
    assert.equal(computeStreak(ago(2, 3, 4), TODAY).current, 3);
  });

  it('is broken when yesterday was missed and the month’s freeze is spent', () => {
    // The 14th was already frozen; missing yesterday (the 19th) ends it.
    const s = computeStreak(ago(2, 3, 4, 5, 7, 8), TODAY);
    assert.equal(s.current, 0);
    assert.equal(s.best, 6);
  });

  it('is zero once the last goal day is three or more days back, keeping the best', () => {
    const s = computeStreak(ago(3, 4, 5, 6, 7), TODAY);
    assert.equal(s.current, 0);
    assert.equal(s.best, 5);
  });

  it('ignores duplicate and future days', () => {
    const s = computeStreak([...ago(0, 0, 1), shiftDay(TODAY, 1)], TODAY);
    assert.equal(s.current, 2);
  });
});

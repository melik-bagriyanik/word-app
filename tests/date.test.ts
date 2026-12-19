import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  addDays,
  dayKey,
  daysBetween,
  endOfDay,
  monthOf,
  parseDayKey,
  recentDays,
  shiftDay,
  startOfDay,
} from '@/lib/date';

// A zone with daylight saving time, so the 23- and 25-hour days are exercised
// whatever zone the machine running the suite is in. node --test runs every
// file in its own process, so this doesn't leak into the other files.
process.env.TZ = 'America/New_York';

const HOUR = 3_600_000;

describe('day keys', () => {
  it('are the local calendar day', () => {
    assert.equal(dayKey(new Date(2026, 0, 5, 23, 59).getTime()), '2026-01-05');
    assert.equal(dayKey(new Date(2026, 0, 6, 0, 0).getTime()), '2026-01-06');
  });

  it('round-trip through parseDayKey', () => {
    for (const key of ['2026-03-08', '2026-11-01', '2028-02-29']) {
      assert.equal(dayKey(parseDayKey(key)), key);
      assert.equal(new Date(parseDayKey(key)).getHours(), 0);
    }
  });

  it('shift across months, years and leap days', () => {
    assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
    assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
    assert.equal(shiftDay('2028-03-01', -1), '2028-02-29');
  });

  it('list the recent days oldest first, ending today', () => {
    assert.deepEqual(recentDays(3, '2026-03-09'), ['2026-03-07', '2026-03-08', '2026-03-09']);
    assert.equal(monthOf('2026-03-09'), '2026-03');
  });
});

describe('daylight saving time', () => {
  it('keeps local midnight across the 23-hour spring-forward day', () => {
    const sat = new Date(2026, 2, 7).getTime();
    const sun = addDays(sat, 1); // clocks go forward at 02:00 on Sunday 8 March
    const mon = addDays(sat, 2);
    assert.equal(dayKey(mon), '2026-03-09');
    assert.equal(new Date(mon).getHours(), 0);
    assert.equal(mon - sun, 23 * HOUR);
  });

  it('and across the 25-hour fall-back day', () => {
    const sat = new Date(2026, 9, 31).getTime();
    const sun = addDays(sat, 1); // clocks go back at 02:00 on Sunday 1 November
    const mon = addDays(sat, 2);
    assert.equal(dayKey(mon), '2026-11-02');
    assert.equal(mon - sun, 25 * HOUR);
  });

  it('counts calendar days, not 24-hour blocks', () => {
    assert.equal(daysBetween('2026-03-07', '2026-03-10'), 3);
    assert.equal(daysBetween('2026-10-31', '2026-11-02'), 2);
    assert.equal(daysBetween('2026-03-10', '2026-03-07'), -3);
  });

  it('brackets a short day correctly', () => {
    const noon = new Date(2026, 2, 8, 12).getTime();
    assert.equal(startOfDay(noon), new Date(2026, 2, 8).getTime());
    assert.equal(endOfDay(noon) + 1, new Date(2026, 2, 9).getTime());
    assert.equal(endOfDay(noon) + 1 - startOfDay(noon), 23 * HOUR);
  });
});

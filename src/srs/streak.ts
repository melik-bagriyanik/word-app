import { daysBetween, monthOf, shiftDay, type DayKey } from '@/lib/date';

export type Streak = {
  /** Consecutive goal days up to today (or yesterday, while today is still open). */
  current: number;
  best: number;
  todayMet: boolean;
};

/**
 * The streak, from the set of days on which the daily goal was met.
 *
 * Fairness rules from the plan (§10):
 *   - Today not being met yet doesn't break anything; the day isn't over.
 *   - One freeze per calendar month, granted silently: a single missed day
 *     between two goal days is bridged (not counted, but not a break). A
 *     second miss in the same month breaks the streak.
 *
 * One forward pass, so `best` and `current` agree on where freezes went.
 */
export function computeStreak(goalDays: Iterable<DayKey>, today: DayKey): Streak {
  const days = [...new Set(goalDays)].filter((d) => d <= today).sort();
  const frozenMonths = new Set<string>();

  let run = 0;
  let best = 0;
  let prev: DayKey | null = null;

  for (const day of days) {
    if (prev === null) {
      run = 1;
    } else {
      const gap = daysBetween(prev, day);
      const missed = shiftDay(prev, 1);
      if (gap === 1) {
        run += 1;
      } else if (gap === 2 && !frozenMonths.has(monthOf(missed))) {
        frozenMonths.add(monthOf(missed));
        run += 1;
      } else {
        run = 1;
      }
    }
    best = Math.max(best, run);
    prev = day;
  }

  if (prev === null) {
    return { current: 0, best: 0, todayMet: false };
  }

  const sinceLast = daysBetween(prev, today);
  let current = 0;
  if (sinceLast <= 1) {
    current = run;
  } else if (sinceLast === 2 && !frozenMonths.has(monthOf(shiftDay(today, -1)))) {
    // Yesterday was missed, but this month's freeze is still there: the
    // streak survives if today's goal gets met.
    current = run;
  }

  return { current, best, todayMet: prev === today };
}

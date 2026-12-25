/**
 * User-local day math.
 *
 * A "day" is the learner's calendar day in the device's time zone: the daily
 * goal and the streak roll over at local midnight, never at UTC midnight. Days
 * travel as 'YYYY-MM-DD' strings — sortable, comparable with `<`, and immune
 * to the 23- and 25-hour days that DST produces, which a millisecond offset is
 * not.
 *
 * Pure and dependency-free so the scheduler and its tests can use it in Node.
 */

export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;

/** 'YYYY-MM-DD' in local time. */
export type DayKey = string;

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function dayKey(ms: number): DayKey {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight at the start of the day containing `ms`. */
export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * Calendar arithmetic: the same wall-clock time `n` days later. Goes through
 * Date#setDate rather than adding 24 h, so local midnight stays local midnight
 * across a DST change.
 */
export function addDays(ms: number, n: number): number {
  const d = new Date(ms);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

/** The last millisecond of the local day containing `ms`. */
export function endOfDay(ms: number): number {
  return addDays(startOfDay(ms), 1) - 1;
}

/** Local midnight of a day key. */
export function parseDayKey(key: DayKey): number {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

export function shiftDay(key: DayKey, n: number): DayKey {
  return dayKey(addDays(parseDayKey(key), n));
}

/** Whole calendar days from `a` to `b` (positive when `b` is later). */
export function daysBetween(a: DayKey, b: DayKey): number {
  return Math.round((parseDayKey(b) - parseDayKey(a)) / DAY_MS);
}

/** The `n` days ending with `today`, oldest first. */
export function recentDays(n: number, today: DayKey): DayKey[] {
  return Array.from({ length: n }, (_, i) => shiftDay(today, i - (n - 1)));
}

/** The calendar week holding `day`, Monday to Sunday: Turkish weeks start on Monday. */
export function weekOf(day: DayKey): DayKey[] {
  const monday = shiftDay(day, -((new Date(parseDayKey(day)).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => shiftDay(monday, i));
}

/** 'YYYY-MM' — the unit of the monthly streak freeze. */
export function monthOf(key: DayKey): string {
  return key.slice(0, 7);
}

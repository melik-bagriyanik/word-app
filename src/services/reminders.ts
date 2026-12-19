import { addDays, startOfDay } from '@/lib/date';
import { goalMinutes, parseClock } from '@/lib/format';

/**
 * Which reminders to schedule (plan §7): one a day at the learner's chosen
 * time, saying what is really waiting — "12 kelime tekrar için hazır" when
 * reviews are due by then, the day's new words otherwise. Never on a day
 * whose goal is already met with nothing due: no fake nudges.
 *
 * Pure, so it is unit-tested; src/services/notifications.ts schedules the
 * result. The schedule is rebuilt every time the app goes to the background,
 * so the counts are as fresh as the last session.
 */

export type ReminderInput = {
  now: number;
  /** Local 'HH:MM', or null for no reminders. */
  reminderTime: string | null;
  goal: number;
  goalMetToday: boolean;
  /** How many reviews will be due by `at`, on today's schedule. */
  dueBy: (at: number) => number;
  /** How many days ahead to cover; iOS allows 64 pending notifications. */
  days?: number;
};

export type PlannedReminder = {
  at: number;
  title: string;
  body: string;
  /** Where a tap on it leads. */
  url: '/review' | '/learn';
};

export function planReminders(input: ReminderInput): PlannedReminder[] {
  const minuteOfDay = input.reminderTime === null ? null : parseClock(input.reminderTime);
  if (minuteOfDay === null) {
    return [];
  }
  const out: PlannedReminder[] = [];
  const today = startOfDay(input.now);
  for (let offset = 0; offset < (input.days ?? 7); offset += 1) {
    // Set on a Date rather than added as milliseconds: 19:00 stays 19:00
    // across a daylight-saving change.
    const day = new Date(addDays(today, offset));
    day.setHours(Math.floor(minuteOfDay / 60), minuteOfDay % 60, 0, 0);
    const at = day.getTime();
    if (at <= input.now) {
      continue;
    }
    const due = input.dueBy(at);
    if (due > 0) {
      out.push({
        at,
        title: 'Tekrar zamanı',
        body: `${due} kelime tekrar için hazır`,
        url: '/review',
      });
    } else if (!(offset === 0 && input.goalMetToday)) {
      out.push({
        at,
        title: 'Bugünün kelimeleri',
        body: `${input.goal} yeni kelime seni bekliyor · ~${goalMinutes(input.goal)} dk`,
        url: '/learn',
      });
    }
  }
  return out;
}

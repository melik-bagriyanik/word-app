import { parseDayKey, shiftDay, type DayKey } from '@/lib/date';
import type { DayStats, WordStatus } from '@/types/srs';

/**
 * The arithmetic behind the statistics and browsing screens, kept pure so it
 * is unit-tested without a device: the activity heatmap, and progress
 * grouped by level or category.
 */

// ─── Heatmap ──────────────────────────────────────────────────────────────────

/** 0 = no practice, 1–3 = part of the goal, 4 = goal met. */
export type HeatLevel = 0 | 1 | 2 | 3 | 4;

export type HeatCell = {
  day: DayKey;
  cards: number;
  goalMet: boolean;
  level: HeatLevel;
  /** After today: drawn as blank space, never as a missed day. */
  future: boolean;
};

export type Heatmap = {
  /** One column per week, oldest first. Each column runs Monday → Sunday. */
  weeks: HeatCell[][];
  /** Days in the window with at least one card. */
  activeDays: number;
  /** Days in the window on which the goal was met. */
  goalDays: number;
  cards: number;
  first: DayKey;
  last: DayKey;
};

export const HEATMAP_WEEKS = 12;

/** Monday = 0 … Sunday = 6: Turkish weeks start on Monday. */
export function weekdayIndex(day: DayKey): number {
  return (new Date(parseDayKey(day)).getDay() + 6) % 7;
}

/** How full a day was, measured against the goal in force that day. */
export function heatLevel(cards: number, goal: number, goalMet: boolean): HeatLevel {
  if (goalMet || (cards > 0 && cards >= goal)) {
    return 4;
  }
  if (cards <= 0) {
    return 0;
  }
  const ratio = goal > 0 ? cards / goal : 1;
  if (ratio >= 2 / 3) {
    return 3;
  }
  return ratio >= 1 / 3 ? 2 : 1;
}

/** The Monday that opens the heatmap: `weeks` columns, the last one holding today. */
export function heatmapStart(today: DayKey, weeks = HEATMAP_WEEKS): DayKey {
  return shiftDay(today, -weekdayIndex(today) - 7 * (weeks - 1));
}

/** `days` may hold any days at all; only those inside the window are used. */
export function buildHeatmap(days: readonly DayStats[], today: DayKey, weeks = HEATMAP_WEEKS): Heatmap {
  const byDay = new Map(days.map((d) => [d.day, d]));
  const first = heatmapStart(today, weeks);
  const columns: HeatCell[][] = [];
  let activeDays = 0;
  let goalDays = 0;
  let cards = 0;

  for (let w = 0; w < weeks; w += 1) {
    const column: HeatCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const day = shiftDay(first, w * 7 + d);
      const future = day > today;
      const stats = future ? undefined : byDay.get(day);
      const dayCards = stats?.cards ?? 0;
      const met = stats?.goalMet ?? false;
      if (dayCards > 0) {
        activeDays += 1;
        cards += dayCards;
      }
      if (met) {
        goalDays += 1;
      }
      column.push({
        day,
        cards: dayCards,
        goalMet: met,
        level: stats ? heatLevel(dayCards, stats.goal, met) : 0,
        future,
      });
    }
    columns.push(column);
  }

  return { weeks: columns, activeDays, goalDays, cards, first, last: today };
}

// ─── Progress by group ────────────────────────────────────────────────────────

export type GroupProgress = {
  total: number;
  /** Answered at least once and still in rotation, or learned. */
  seen: number;
  learned: number;
};

/** Answered and in play: learning, review or learned. Suspended and new words are not counted. */
export function isSeen(status: WordStatus | undefined): boolean {
  return status === 'learning' || status === 'review' || status === 'learned';
}

/**
 * Totals per group, for words that can sit in several groups (categories) or
 * exactly one (levels). Words the learner never touched have no status.
 */
export function groupProgress<W, K>(
  words: readonly W[],
  keysOf: (word: W) => readonly K[],
  statusOf: (word: W) => WordStatus | undefined,
): Map<K, GroupProgress> {
  const groups = new Map<K, GroupProgress>();
  for (const word of words) {
    const status = statusOf(word);
    for (const key of keysOf(word)) {
      const g = groups.get(key) ?? { total: 0, seen: 0, learned: 0 };
      g.total += 1;
      if (isSeen(status)) {
        g.seen += 1;
      }
      if (status === 'learned') {
        g.learned += 1;
      }
      groups.set(key, g);
    }
  }
  return groups;
}

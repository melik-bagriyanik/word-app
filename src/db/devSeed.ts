import { addDays, startOfDay } from '@/lib/date';
import { answer, dueWordIds, setSaved, type Clock } from '@/db/progress';
import type { Sql } from '@/db/sql';
import type { Grade } from '@/types/srs';

/**
 * Demo history for development: a month of plausible study, played through
 * the real `answer()` with a clock that walks forward, so every number on
 * every screen (streak, heatmap, due counts, the story pool) is what the
 * scheduler itself would have produced. Deterministic: the same seed gives
 * the same month.
 */

/** mulberry32: small, fast, good enough for demo data. */
function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type SeedOptions = {
  wordIds: readonly string[];
  now: number;
  days?: number;
  goal?: number;
  seed?: number;
  /** Event ids. The app passes real UUIDs (the server's column is uuid); tests use readable ones. */
  newId?: () => string;
};

export function seedDemoHistory(sql: Sql, options: SeedOptions): { answers: number; days: number } {
  const { wordIds, now, days = 30, goal = 10, seed = 7 } = options;
  const rand = random(seed);
  let ids = 0;
  let clockNow = now;
  const clock: Clock = {
    now: () => clockNow,
    newId: options.newId ?? (() => `demo-${seed}-${(ids += 1)}`),
    random: rand,
  };

  let nextNew = 0;
  let answers = 0;
  let studied = 0;
  for (let back = days; back >= 1; back -= 1) {
    // Two skipped days in the month, so the streak and its freeze have something to show.
    if (back === 19 || back === 11) {
      continue;
    }
    // A session in the evening, a few minutes long.
    clockNow = addDays(startOfDay(now), -back) + 19 * 3600_000 + Math.floor(rand() * 3600_000);
    const due = dueWordIds(sql, clockNow, 40);
    const fresh: string[] = [];
    while (fresh.length < Math.max(0, goal - due.length / 2) && nextNew < wordIds.length) {
      fresh.push(wordIds[nextNew]!);
      nextNew += 1;
    }
    for (const wordId of [...due, ...fresh]) {
      // Easier on review than on first sight; one word in five forgotten.
      const roll = rand();
      const grade: Grade = roll < 0.2 ? 0 : roll < 0.3 ? 1 : roll < 0.9 ? 2 : 3;
      answer(sql, clock, {
        wordId,
        grade,
        source: due.includes(wordId) ? 'review' : 'deck',
        elapsedMs: 2500 + Math.floor(rand() * 5000),
        dailyGoal: goal,
      });
      answers += 1;
      clockNow += 20_000 + Math.floor(rand() * 15_000);
    }
    studied += 1;
  }
  // A few saved words, newest first.
  clockNow = now - 3600_000;
  for (const wordId of wordIds.slice(0, 8)) {
    setSaved(sql, clock, wordId, true);
    clockNow += 60_000;
  }
  return { answers, days: studied };
}

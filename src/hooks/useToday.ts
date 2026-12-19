import { useLive } from '@/db';
import { countDue, getDay, goalDays, nextDueAt, savedWords, strugglingWordIds } from '@/db/progress';
import { dayKey } from '@/lib/date';
import { computeStreak, type Streak } from '@/srs/streak';
import { useSettingsStore } from '@/store/useSettingsStore';

export type TodaySummary = {
  /** Distinct cards answered today in the deck or a review. */
  cards: number;
  goal: number;
  goalMet: boolean;
  newLearned: number;
  streak: Streak;
  /** Reviews due right now. */
  due: number;
  nextDue: number | null;
  /** The story pool: words whose last answer was a miss. */
  struggling: number;
  saved: number;
};

/** The numbers the home screen, the tab bar and the deck header share. */
export function useToday(): TodaySummary {
  const goal = useSettingsStore((s) => s.dailyGoal);
  return useLive(
    (sql) => {
      const now = Date.now();
      const today = dayKey(now);
      const day = getDay(sql, today);
      const cards = day?.cards ?? 0;
      return {
        cards,
        goal,
        // The stored flag is sticky for the goal that was in force; a goal
        // lowered later in the day also counts as met.
        goalMet: (day?.goalMet ?? false) || cards >= goal,
        newLearned: day?.newLearned ?? 0,
        streak: computeStreak(goalDays(sql), today),
        due: countDue(sql, now),
        nextDue: nextDueAt(sql, now),
        struggling: strugglingWordIds(sql, 100).length,
        saved: savedWords(sql).length,
      };
    },
    [goal],
  );
}

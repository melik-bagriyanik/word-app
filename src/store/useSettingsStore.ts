import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { trackHydration } from '@/store/hydration';
import type { StoryLength } from '@/types/story';
import type { CefrLevel } from '@/types/word';

/**
 * The learner's choices: what onboarding asks, and what Settings changes.
 *
 * Small and non-secret, so AsyncStorage is right for it. Progress itself
 * lives in SQLite; nothing here is derived from it.
 */

export const DAILY_GOALS = [5, 10, 20, 30] as const;
export type DailyGoal = (typeof DAILY_GOALS)[number];

export const REASONS = ['ielts', 'work', 'travel', 'exams', 'general'] as const;
export type Reason = (typeof REASONS)[number];

export const REASON_LABELS: Record<Reason, string> = {
  ielts: 'IELTS / TOEFL',
  work: 'İş hayatı',
  travel: 'Seyahat',
  exams: 'YDS / YÖKDİL',
  general: 'Kendimi geliştirmek',
};

/** The levels a learner can pick. C2 is out of the MVP corpus (plan §11). */
export const LEARNER_LEVELS: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

export type Settings = {
  onboarded: boolean;
  level: CefrLevel;
  dailyGoal: DailyGoal;
  reasons: Reason[];
  /** Local 'HH:MM', or null for no reminder. */
  reminderTime: string | null;
  /** Turkish translations of example sentences on the card. */
  showTranslations: boolean;
  haptics: boolean;
  /** Say the headword aloud when a card comes up. */
  autoPronounce: boolean;
  /** How many cards have shown the "tap for detail · swipe to answer" hint. */
  cardHintsShown: number;
  storyLength: StoryLength;
  /** Story reader text size, as a multiple of the reading style. */
  readerScale: number;
  /** When the "save your progress" card was last dismissed; it comes back after three days. */
  accountPromptDismissedAt: number | null;
};

type SettingsStore = Settings & {
  update: (patch: Partial<Settings>) => void;
  noteCardHintShown: () => void;
};

const defaults: Settings = {
  onboarded: false,
  level: 'B1',
  dailyGoal: 10,
  reasons: [],
  reminderTime: null,
  showTranslations: true,
  haptics: true,
  autoPronounce: false,
  cardHintsShown: 0,
  storyLength: 'short',
  readerScale: 1,
  accountPromptDismissedAt: null,
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      ...defaults,
      update: (patch) => set(patch),
      noteCardHintShown: () => set((s) => ({ cardHintsShown: s.cardHintsShown + 1 })),
    }),
    {
      name: 'lexio:settings',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ update: _u, noteCardHintShown: _n, ...settings }): Settings => settings,
      onRehydrateStorage: trackHydration<SettingsStore>('lexio:settings'),
    },
  ),
);

/** Outside React (notifications, sync, the deck's queue builder). */
export function getSettings(): Settings {
  return useSettingsStore.getState();
}

export { goalMinutes } from '@/lib/format';

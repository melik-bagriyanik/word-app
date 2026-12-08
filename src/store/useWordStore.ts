import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { trackHydration } from '@/store/hydration';
import type { WordAnswer } from '@/types/word';

/**
 * The learner's progress through the deck, and the story pool.
 *
 * Two separate facts, kept separate on purpose:
 *   answers      — has this card been answered in the current pass of the deck?
 *   unknownWords — the "Öğreneceğim" pool that stories are built from.
 *
 * Resetting the deck clears `answers` only, so a reset never empties the pool.
 * A pooled word that comes round again and is answered "Biliyorum" leaves the
 * pool — that is the learning loop closing.
 *
 * Stores word ids, never word objects: the corpus is the source of truth for
 * content, and ids survive a corpus update.
 */

export type WordProgress = {
  answers: Record<string, WordAnswer>;
  /** Pool order: oldest first, most recently added last. */
  unknownWords: string[];
};

type WordStore = WordProgress & {
  markKnown: (id: string) => void;
  markUnknown: (id: string) => void;
  resetDeck: () => void;
  /** Puts back a snapshot taken before an answer — the toast's "Geri al". */
  restore: (snapshot: WordProgress) => void;
};

export const useWordStore = create<WordStore>()(
  persist(
    (set) => ({
      answers: {},
      unknownWords: [],

      markKnown: (id) =>
        set((s) => ({
          answers: { ...s.answers, [id]: 'known' },
          unknownWords: s.unknownWords.filter((x) => x !== id),
        })),

      markUnknown: (id) =>
        set((s) => ({
          answers: { ...s.answers, [id]: 'unknown' },
          // Re-adding moves the word to the end: it is now the most recent.
          unknownWords: [...s.unknownWords.filter((x) => x !== id), id],
        })),

      resetDeck: () => set({ answers: {} }),

      restore: ({ answers, unknownWords }) => set({ answers, unknownWords }),
    }),
    {
      name: 'lexio:words',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ answers, unknownWords }): WordProgress => ({ answers, unknownWords }),
      onRehydrateStorage: trackHydration<WordStore>('lexio:words'),
    },
  ),
);

export function snapshotWordProgress(): WordProgress {
  const { answers, unknownWords } = useWordStore.getState();
  return { answers, unknownWords };
}

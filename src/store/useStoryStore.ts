import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { trackHydration } from '@/store/hydration';
import type { Story } from '@/types/story';

/**
 * Generated stories, newest first. Persisted so a story survives a cold start
 * and can be re-read offline: generating one costs a model call and a share
 * of the learner's daily quota.
 */

/** About 3 KB a story; the oldest go first past this. */
export const MAX_SAVED_STORIES = 50;

type StoryStore = {
  stories: Story[];
  /**
   * Adds a story at the top. The server answers a repeated request with the
   * story it already wrote, under the same id: that moves the existing entry
   * up instead of listing it twice.
   */
  addStory: (story: Story) => void;
  removeStory: (id: string) => void;
};

export const useStoryStore = create<StoryStore>()(
  persist(
    (set) => ({
      stories: [],
      addStory: (story) =>
        set((s) => ({
          stories: [story, ...s.stories.filter((x) => x.id !== story.id)].slice(0, MAX_SAVED_STORIES),
        })),
      removeStory: (id) => set((s) => ({ stories: s.stories.filter((x) => x.id !== id) })),
    }),
    {
      name: 'lexio:stories',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ stories }) => ({ stories }),
      onRehydrateStorage: trackHydration<StoryStore>('lexio:stories'),
    },
  ),
);

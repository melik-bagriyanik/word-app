import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { trackHydration } from '@/store/hydration';
import type { Story } from '@/types/story';

/**
 * Generated stories, newest first. Persisted so a story survives a cold start
 * and can be re-read offline — generating one costs a model call.
 */

type StoryStore = {
  stories: Story[];
  addStory: (story: Story) => void;
  removeStory: (id: string) => void;
};

export const useStoryStore = create<StoryStore>()(
  persist(
    (set) => ({
      stories: [],
      addStory: (story) => set((s) => ({ stories: [story, ...s.stories] })),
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

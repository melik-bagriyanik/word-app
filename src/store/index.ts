import { useHydrationSettled } from '@/store/hydration';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useStoryStore } from '@/store/useStoryStore';

export { useStoryStore } from '@/store/useStoryStore';
export { getSettings, useSettingsStore } from '@/store/useSettingsStore';

/**
 * Every persisted store, referenced by value. A store registers with the
 * hydration gate when its module is evaluated; naming them here forces that
 * evaluation before the gate is first read — even under Metro's inline
 * requires, where a bare re-export would load lazily and the gate could open
 * before any store had registered.
 *
 * Progress is not here: it lives in SQLite (src/db).
 */
const PERSISTED_STORES = [useSettingsStore, useStoryStore] as const;

/** True once every persisted store has been restored from disk (or failed to be). */
export function useStoresHydrated(): boolean {
  void PERSISTED_STORES;
  return useHydrationSettled();
}

import { useSyncExternalStore } from 'react';

/**
 * Tracks whether every persisted store has been restored from disk.
 *
 * Why not zustand's own `persist.hasHydrated()`: when reading storage fails,
 * zustand leaves that flag false forever and never fires `onFinishHydration`.
 * Gating the splash screen on it would turn one corrupt AsyncStorage entry
 * into an app that never opens. `onRehydrateStorage`'s callback, by contrast,
 * runs on success *and* on failure — so that is what this listens to.
 */

const pending = new Set<string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Pass the result as a persisted store's `onRehydrateStorage`. Registers the
 * store as pending immediately, and clears it once hydration settles.
 *
 * Give `S` explicitly (`trackHydration<MyStore>(…)`): left to inference, its
 * parameter types would widen the whole store to `unknown`.
 */
export function trackHydration<S>(name: string): (state: S) => (state?: S, error?: unknown) => void {
  pending.add(name);

  return () => (_state, error) => {
    if (error !== undefined && __DEV__) {
      console.warn(`[store] "${name}" could not be restored; starting empty.`, error);
    }
    pending.delete(name);
    listeners.forEach((listener) => listener());
  };
}

/** Prefer `useStoresHydrated` from '@/store', which guarantees the stores are registered first. */
export function useHydrationSettled(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => pending.size === 0,
    () => true,
  );
}

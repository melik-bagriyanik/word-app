import { useFonts } from 'expo-font';

import { useStoresHydrated } from '@/store';
import { fontMap } from '@/theme/fonts';

/**
 * Gates the splash screen. Nothing renders until every custom face is loaded
 * and the persisted stores are restored — a first frame in the system font
 * that reflows into Fraunces, or a deck that starts at card one and then jumps
 * to card six, both read as cheap.
 *
 * Step 6 adds the bundled corpus.db copy to this gate.
 */
export function useAppReady(): boolean {
  const [loaded, error] = useFonts(fontMap);
  const hydrated = useStoresHydrated();

  // A missing font must not deadlock the splash screen: render in the fallback
  // face and let Sentry (step 18) report it. The store gate cannot deadlock
  // either — it opens on a failed restore too (see store/hydration.ts).
  return (loaded || error !== null) && hydrated;
}

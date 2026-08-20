import { useFonts } from 'expo-font';

import { fontMap } from '@/theme/fonts';

/**
 * Gates the splash screen. Nothing renders until every custom face is loaded —
 * a first frame in the system font that then reflows into Fraunces is the kind
 * of flash that reads as cheap.
 *
 * Step 6 adds the bundled corpus.db copy to this gate.
 */
export function useAppReady(): boolean {
  const [loaded, error] = useFonts(fontMap);

  // A missing font must not deadlock the splash screen: render in the fallback
  // face and let Sentry (step 18) report it.
  return loaded || error !== null;
}

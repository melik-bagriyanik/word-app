import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';

import { prepareDatabase } from '@/db/bootstrap';
import { useStoresHydrated } from '@/store';
import { fontMap } from '@/theme/fonts';

/**
 * Gates the splash screen. Nothing renders until every custom face is loaded,
 * the persisted stores are restored and the database is open and migrated — a
 * first frame in the system font that reflows into Fraunces, or a home ring
 * that starts at zero and then jumps, both read as cheap.
 */
export function useAppReady(): boolean {
  const [loaded, error] = useFonts(fontMap);
  const hydrated = useStoresHydrated();
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    let alive = true;
    // prepareDatabase never rejects; it logs and carries on.
    void prepareDatabase().then(() => {
      if (alive) {
        setDbReady(true);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  // A missing font must not deadlock the splash screen: render in the fallback
  // face instead. The store gate cannot deadlock either — it opens on a failed
  // restore too (see store/hydration.ts).
  return (loaded || error !== null) && hydrated && dbReady;
}

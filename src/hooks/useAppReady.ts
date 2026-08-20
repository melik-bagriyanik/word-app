/**
 * Gates the splash screen. Step 1 has nothing to load, so this is always ready
 * — but the gate exists now because step 2 (fonts) and step 6 (copying the
 * bundled corpus.db into place) both hang off it, and both must complete
 * before the first frame renders.
 */
export function useAppReady(): boolean {
  return true;
}

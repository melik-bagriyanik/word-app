/**
 * Reads the answers the pre-database app kept in AsyncStorage (a zustand
 * persist blob: { state: { answers: { [wordId]: 'known' | 'unknown' } } }).
 * Pure, so it is tested without React Native; bootstrap.ts does the I/O.
 */
export function parseLegacy(raw: string | null): Record<string, 'known' | 'unknown'> | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const answers =
      typeof parsed === 'object' && parsed !== null && 'state' in parsed
        ? (parsed as { state?: { answers?: unknown } }).state?.answers
        : undefined;
    if (typeof answers !== 'object' || answers === null) {
      return null;
    }
    const clean: Record<string, 'known' | 'unknown'> = {};
    for (const [id, value] of Object.entries(answers)) {
      if (value === 'known' || value === 'unknown') {
        clean[id] = value;
      }
    }
    return clean;
  } catch {
    return null;
  }
}

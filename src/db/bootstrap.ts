import AsyncStorage from '@react-native-async-storage/async-storage';

import { db, getSql } from '@/db';
import { parseLegacy } from '@/db/legacy';
import { logError } from '@/lib/logger';
import { useSettingsStore } from '@/store/useSettingsStore';

export { parseLegacy };

/** Where the pre-database app kept its answers (a zustand persist blob). */
const LEGACY_KEY = 'lexio:words';
const LEGACY_DONE = 'legacy:words-imported';

/**
 * Opens and migrates the database, then carries over progress from the
 * AsyncStorage version of the app, once. Runs behind the splash screen.
 */
export async function prepareDatabase(): Promise<void> {
  try {
    getSql();
  } catch (error) {
    // Without a database there is no progress to show; the screens fall back
    // to their empty states rather than the app refusing to open.
    logError(error, { where: 'db-open' });
    return;
  }

  if (db.getKv(LEGACY_DONE) === '1') {
    return;
  }
  try {
    const raw = await AsyncStorage.getItem(LEGACY_KEY);
    const answers = parseLegacy(raw);
    if (answers && Object.keys(answers).length > 0) {
      db.importLegacy(answers);
      // Someone with answers already used the app: don't walk them through onboarding.
      useSettingsStore.getState().update({ onboarded: true });
    }
    db.setKv(LEGACY_DONE, '1');
    await AsyncStorage.removeItem(LEGACY_KEY);
  } catch (error) {
    logError(error, { where: 'legacy-import' });
  }
}

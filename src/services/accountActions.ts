import { db, getSql } from '@/db';
import { logError } from '@/lib/logger';
import { deleteAccount, ensureSession, signOut } from '@/services/auth';
import { useDeckStore } from '@/store/useDeckStore';
import { dirtyDays, dirtyWords, unsyncedEvents } from '@/sync/local';
import { syncNow } from '@/sync/engine';

/**
 * The account actions of Settings (plan §6, screen 12), each leaving the
 * device in a clean state: a wiped database, a fresh deck, and — when the
 * backend is on — a new anonymous user to sync to.
 */

function wipeLocal(): void {
  db.reset();
  useDeckStore.getState().rebuild();
}

/** True while this device holds progress the server hasn't received. */
export function hasUnsyncedProgress(): boolean {
  const sql = getSql();
  return dirtyWords(sql, 1).length + dirtyDays(sql, 1).length + unsyncedEvents(sql, 1).length > 0;
}

/** One last sync before signing out; false when something is still unsent. */
export async function flushBeforeSignOut(): Promise<boolean> {
  await syncNow();
  return !hasUnsyncedProgress();
}

/**
 * Progress stays in the account and comes back on the next sign-in; this
 * device starts over. Call flushBeforeSignOut first.
 */
export async function signOutAndWipe(): Promise<void> {
  await signOut();
  wipeLocal();
  await ensureSession();
}

/** Deletes the account with all its server rows, then this device's copy. */
export async function deleteAccountAndData(): Promise<void> {
  await deleteAccount();
  wipeLocal();
  await ensureSession();
}

/**
 * "İlerlemeyi sıfırla" for a device without an email account. With a
 * backend, the anonymous account goes too — otherwise the next sync would
 * bring every row straight back.
 */
export async function resetAllProgress(withServer: boolean): Promise<void> {
  if (withServer) {
    try {
      await deleteAccount();
    } catch (error) {
      // Offline: the old anonymous rows stay on the server, orphaned, and the
      // device moves to a new user, so they never come back here.
      logError(error, { where: 'resetAllProgress.deleteAccount' });
      await signOut();
    }
  }
  wipeLocal();
  if (withServer) {
    await ensureSession();
  }
}

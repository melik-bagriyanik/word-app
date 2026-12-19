import * as Crypto from 'expo-crypto';
import { useMemo, useSyncExternalStore } from 'react';

import { getSql } from '@/db/client';
import * as progress from '@/db/progress';
import type { Sql } from '@/db/sql';

/**
 * The app's door to its progress data. Screens call `db.*` to write and
 * `useLive` to read; nothing outside src/db and src/sync touches SQL.
 *
 * Every write bumps a version number. `useLive` re-runs its query when the
 * version changes, so a swipe on the deck updates the home ring, the tab
 * badge and the statistics without any of them knowing about each other.
 * Reads are synchronous — SQLite answers in microseconds for this data — so
 * a screen renders its numbers on the first frame, with no spinner.
 */

const clock: progress.Clock = {
  now: () => Date.now(),
  newId: () => Crypto.randomUUID(),
};

let version = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getVersion() {
  return version;
}

/**
 * Tells every live query to re-read. Called after each write here, after a
 * sync pull, and when the app returns to the foreground (the day may have
 * changed, and with it what is due).
 */
export function notifyDataChanged(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

function write<T>(task: (sql: Sql) => T): T {
  const result = task(getSql());
  notifyDataChanged();
  return result;
}

export const db = {
  answer: (input: progress.AnswerInput) => write((sql) => progress.answer(sql, clock, input)),
  undo: (token: progress.UndoToken) => write((sql) => progress.undoAnswer(sql, clock, token)),
  storyTap: (storyId: string, wordId: string) =>
    write((sql) => progress.recordStoryTap(sql, clock, storyId, wordId)),
  setSaved: (wordId: string, saved: boolean) =>
    write((sql) => progress.setSaved(sql, clock, wordId, saved)),
  setStatus: (wordId: string, action: progress.StatusAction) =>
    write((sql) => progress.setStatus(sql, clock, wordId, action)),
  report: (wordId: string, reason: string, note: string | null) =>
    write((sql) => progress.addWordReport(sql, clock, wordId, reason, note)),
  importLegacy: (answers: Record<string, 'known' | 'unknown'>) =>
    write((sql) => progress.importLegacyAnswers(sql, clock, answers)),
  reset: () => write((sql) => progress.resetProgress(sql)),
  getKv: (key: string) => progress.getKv(getSql(), key),
  setKv: (key: string, value: string) => progress.setKv(getSql(), key, value),
  /** For one-off reads outside React (notifications, sync). */
  read: <T>(query: (sql: Sql) => T): T => query(getSql()),
};

export function useDbVersion(): number {
  return useSyncExternalStore(subscribe, getVersion, getVersion);
}

/**
 * A query that stays current. `deps` are the values the query reads besides
 * the database (a word id, a filter), as with useMemo.
 *
 *   const due = useLive((sql) => countDue(sql, Date.now()), []);
 */
export function useLive<T>(query: (sql: Sql) => T, deps: readonly unknown[]): T {
  const v = useDbVersion();
  // The query is re-run when the data or one of the caller's deps changes,
  // and not on unrelated renders.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => query(getSql()), [v, ...deps]);
}

export { getSql };

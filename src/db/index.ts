import * as Crypto from 'expo-crypto';
import { useMemo, useSyncExternalStore } from 'react';

import { setNotebookWords } from '@/data/words';
import { getSql as openSql } from '@/db/client';
import * as notebook from '@/db/notebook';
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

/** Hands the notebook's words to the word lookups (src/data/words.ts), so getWordById knows them. */
function registerNotebook(sql: Sql): void {
  setNotebookWords(notebook.listNotebook(sql).map(notebook.toWord));
}

let notebookRegistered = false;

/**
 * The database, opened and migrated on first use. The first call also
 * registers the notebook's words; it runs behind the splash screen
 * (src/db/bootstrap.ts), before any screen can look a word up.
 */
export function getSql(): Sql {
  const sql = openSql();
  if (!notebookRegistered) {
    registerNotebook(sql);
    notebookRegistered = true;
  }
  return sql;
}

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
  undoStatus: (token: progress.StatusUndo) => write((sql) => progress.undoStatus(sql, clock, token)),
  report: (wordId: string, reason: string, note: string | null) =>
    write((sql) => progress.addWordReport(sql, clock, wordId, reason, note)),
  importLegacy: (answers: Record<string, 'known' | 'unknown'>) =>
    write((sql) => progress.importLegacyAnswers(sql, clock, answers)),
  reset: () =>
    write((sql) => {
      progress.resetProgress(sql);
      registerNotebook(sql);
    }),
  addNotebookWord: (input: notebook.NotebookInput) =>
    write((sql) => {
      const entry = notebook.addNotebookWord(sql, clock, input);
      registerNotebook(sql);
      return entry;
    }),
  updateNotebookWord: (id: string, input: notebook.NotebookInput) =>
    write((sql) => {
      const entry = notebook.updateNotebookWord(sql, clock, id, input);
      registerNotebook(sql);
      return entry;
    }),
  deleteNotebookWord: (id: string) =>
    write((sql) => {
      const undo = notebook.deleteNotebookWord(sql, id);
      registerNotebook(sql);
      return undo;
    }),
  restartNotebookWord: (id: string) => write((sql) => notebook.restartNotebookWord(sql, clock, id)),
  restoreNotebookWord: (undo: notebook.NotebookUndo) =>
    write((sql) => {
      notebook.restoreNotebookWord(sql, clock, undo);
      registerNotebook(sql);
    }),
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


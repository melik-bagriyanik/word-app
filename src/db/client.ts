import { openDatabaseSync } from 'expo-sqlite';

import { migrate } from '@/db/migrations';
import type { Sql, SqlValue } from '@/db/sql';

/**
 * The app's one database connection, behind the same `Sql` interface the test
 * suite implements with node:sqlite. Opened lazily on first use and migrated
 * before anything can read from it.
 *
 * WAL lets a read run while a write is in progress, and keeps a crash
 * mid-write from corrupting the file.
 */
let instance: Sql | null = null;

export function getSql(): Sql {
  if (instance) {
    return instance;
  }

  const db = openDatabaseSync('lexio.db');
  db.execSync('PRAGMA journal_mode = WAL;');

  let depth = 0;
  const sql: Sql = {
    exec: (source) => db.execSync(source),
    run: (source, params = []) => {
      db.runSync(source, [...params] as SqlValue[]);
    },
    all: <T>(source: string, params: readonly SqlValue[] = []) =>
      db.getAllSync<T>(source, [...params] as SqlValue[]),
    first: <T>(source: string, params: readonly SqlValue[] = []) =>
      db.getFirstSync<T>(source, [...params] as SqlValue[]) ?? null,
    transaction(task) {
      // Re-entrant: an answer inside a bulk import joins the import's transaction.
      if (depth > 0) {
        task();
        return;
      }
      depth += 1;
      try {
        db.withTransactionSync(task);
      } finally {
        depth -= 1;
      }
    },
  };

  migrate(sql);
  instance = sql;
  return sql;
}

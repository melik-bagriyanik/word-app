import { DatabaseSync } from 'node:sqlite';

import { migrate } from '@/db/migrations';
import type { Clock } from '@/db/progress';
import type { Sql, SqlValue } from '@/db/sql';

/** The app's Sql interface over an in-memory node:sqlite database, already migrated. */
export function memorySql(): Sql {
  const sql = blankMemorySql();
  migrate(sql);
  return sql;
}

/** The same, before any migration: for testing the migrations themselves. */
export function blankMemorySql(): Sql {
  const db = new DatabaseSync(':memory:');
  let depth = 0;

  const sql: Sql = {
    exec: (source) => db.exec(source),
    run: (source, params = []) => {
      db.prepare(source).run(...(params as SqlValue[]));
    },
    all: <T>(source: string, params: readonly SqlValue[] = []) =>
      db.prepare(source).all(...(params as SqlValue[])) as T[],
    first: <T>(source: string, params: readonly SqlValue[] = []) =>
      (db.prepare(source).get(...(params as SqlValue[])) as T | undefined) ?? null,
    transaction(task) {
      if (depth > 0) {
        task();
        return;
      }
      depth += 1;
      db.exec('BEGIN');
      try {
        task();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      } finally {
        depth -= 1;
      }
    },
  };

  return sql;
}

type TestClock = Clock & { set(ms: Date | number): void; advance(ms: number): void };

/** A clock you can move by hand, and ids that are easy to read in failures. */
export function testClock(start: Date | number): TestClock {
  let now = typeof start === 'number' ? start : start.getTime();
  let n = 0;
  return {
    now: () => now,
    newId: () => `id-${++n}`,
    set(ms) {
      now = typeof ms === 'number' ? ms : ms.getTime();
    },
    advance(ms) {
      now += ms;
    },
  };
}

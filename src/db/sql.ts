/**
 * The one interface every query in the app is written against.
 *
 * The app backs it with expo-sqlite (src/db/client.ts); the test suite backs
 * it with Node's built-in node:sqlite. Same SQL, same SQLite engine family,
 * so the queries are tested for real instead of against a mock.
 *
 * Synchronous on purpose: SQLite on device answers in well under a
 * millisecond, and a synchronous read lets a screen render its data on the
 * first frame instead of flashing a spinner (plan §5).
 */
export type SqlValue = string | number | null;

export interface Sql {
  /** Runs one or more statements without parameters (schema, pragmas). */
  exec(source: string): void;
  run(source: string, params?: readonly SqlValue[]): void;
  all<T>(source: string, params?: readonly SqlValue[]): T[];
  first<T>(source: string, params?: readonly SqlValue[]): T | null;
  /** Re-entrant: a transaction inside a transaction joins the outer one. */
  transaction(task: () => void): void;
}

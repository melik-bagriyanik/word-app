import type { Sql } from '@/db/sql';

/**
 * Local schema, mirroring the plan's Postgres schema (§4) minus the parts that
 * only make sense on a server (auth, RLS, the corpus tables — the corpus ships
 * in the app bundle as src/data/corpus.ts).
 *
 * Append-only: never edit a migration that has shipped; add the next one.
 * The applied count lives in SQLite's own `PRAGMA user_version`.
 *
 * Every user table carries `dirty` (or `synced`) so the sync engine can push
 * exactly what changed, and `updated_at` for last-write-wins on pull.
 */
export const MIGRATIONS: readonly string[] = [
  /* 1 — initial schema */ `
  CREATE TABLE user_words (
    word_id       TEXT PRIMARY KEY NOT NULL,
    status        TEXT NOT NULL DEFAULT 'new',
    is_saved      INTEGER NOT NULL DEFAULT 0,
    saved_at      INTEGER,
    box           INTEGER NOT NULL DEFAULT 0,
    ease          REAL NOT NULL DEFAULT 2.5,
    interval_days REAL NOT NULL DEFAULT 0,
    due_at        INTEGER,
    reps          INTEGER NOT NULL DEFAULT 0,
    lapses        INTEGER NOT NULL DEFAULT 0,
    last_grade    INTEGER,
    first_seen_at INTEGER,
    last_seen_at  INTEGER,
    updated_at    INTEGER NOT NULL,
    dirty         INTEGER NOT NULL DEFAULT 1
  );
  -- THE query: "what do I review now". Partial, so it stays small as the corpus grows.
  CREATE INDEX user_words_due ON user_words (due_at) WHERE status IN ('learning', 'review');
  CREATE INDEX user_words_saved ON user_words (saved_at) WHERE is_saved = 1;
  CREATE INDEX user_words_dirty ON user_words (updated_at) WHERE dirty = 1;

  -- Append-only. The training set for a future FSRS upgrade.
  CREATE TABLE review_events (
    id              TEXT PRIMARY KEY NOT NULL,
    word_id         TEXT NOT NULL,
    grade           INTEGER NOT NULL,
    source          TEXT NOT NULL,
    elapsed_ms      INTEGER,
    interval_before REAL,
    interval_after  REAL,
    was_new         INTEGER NOT NULL DEFAULT 0,
    reviewed_at     INTEGER NOT NULL,
    day             TEXT NOT NULL,
    synced          INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX review_events_word_day ON review_events (word_id, day);
  CREATE INDEX review_events_time ON review_events (reviewed_at);
  CREATE INDEX review_events_unsynced ON review_events (reviewed_at) WHERE synced = 0;

  -- Pre-aggregated so the statistics screen is one read.
  CREATE TABLE daily_stats (
    day            TEXT PRIMARY KEY NOT NULL,
    cards          INTEGER NOT NULL DEFAULT 0,
    new_learned    INTEGER NOT NULL DEFAULT 0,
    reviewed       INTEGER NOT NULL DEFAULT 0,
    correct        INTEGER NOT NULL DEFAULT 0,
    goal           INTEGER NOT NULL DEFAULT 10,
    goal_met       INTEGER NOT NULL DEFAULT 0,
    seconds_active INTEGER NOT NULL DEFAULT 0,
    updated_at     INTEGER NOT NULL,
    dirty          INTEGER NOT NULL DEFAULT 1
  );

  -- First tap per word per story; only that one counts as a failed recall.
  CREATE TABLE story_taps (
    story_id  TEXT NOT NULL,
    word_id   TEXT NOT NULL,
    tapped_at INTEGER NOT NULL,
    PRIMARY KEY (story_id, word_id)
  );

  -- "Kelime bildir": problems a learner spotted in a card.
  CREATE TABLE word_reports (
    id         TEXT PRIMARY KEY NOT NULL,
    word_id    TEXT NOT NULL,
    reason     TEXT NOT NULL,
    note       TEXT,
    created_at INTEGER NOT NULL,
    synced     INTEGER NOT NULL DEFAULT 0
  );

  -- Small bookkeeping values: sync cursors, one-time migration flags.
  CREATE TABLE kv (
    key   TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,

  /* 2 — drills: the set days a missed or hard word is asked on (src/srs/scheduler.ts) */ `
  ALTER TABLE user_words ADD COLUMN drill TEXT;
  ALTER TABLE user_words ADD COLUMN drill_step INTEGER NOT NULL DEFAULT 0;
  -- Words missed under the old rule were due again ten minutes later; they
  -- join the ten-day drill at its first day instead.
  UPDATE user_words SET drill = 'unknown', drill_step = 0
   WHERE last_grade = 0 AND status = 'learning' AND interval_days = 0;
  `,

  /* 3 — "Kelime defterim": words the learner met somewhere and wrote down (src/db/notebook.ts) */ `
  -- The schedule of each entry is an ordinary user_words row under the same
  -- id ('my-…'), so the reviews, the drills and the statistics treat it like
  -- any other word. The notebook stays on this device: src/sync/local.ts
  -- leaves these rows out of the push.
  CREATE TABLE notebook (
    id         TEXT PRIMARY KEY NOT NULL,
    word       TEXT NOT NULL,
    meaning_tr TEXT NOT NULL,
    note       TEXT,
    example    TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX notebook_created ON notebook (created_at);
  `,
];

export function schemaVersion(sql: Sql): number {
  return sql.first<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
}

/** Brings the database up to the latest schema. Each migration commits on its own. */
export function migrate(sql: Sql): void {
  for (let version = schemaVersion(sql); version < MIGRATIONS.length; version++) {
    const source = MIGRATIONS[version]!;
    sql.transaction(() => {
      sql.exec(source);
      sql.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
}

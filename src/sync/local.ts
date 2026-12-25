import { NOT_NOTEBOOK_ROW } from '@/db/notebook';
import { getUserWord, writeUserWord } from '@/db/progress';
import type { Sql } from '@/db/sql';
import type { Drill, Grade, UserWord, WordStatus } from '@/types/srs';

/**
 * The local half of sync: what to send, what to mark sent, and how to merge
 * what comes back. Pure SQL over the `Sql` interface, so it is tested against
 * a real SQLite in Node; src/sync/engine.ts does the network part.
 *
 * Merge rules (plan §5, and supabase/migrations for the server's copy):
 *   user_words   schedule (drill included): last write wins on updated_at
 *                is_saved: last write wins on saved_at, independently, so a
 *                save is never lost to a review from a device that hadn't seen it
 *                first_seen_at: the earliest
 *   daily_stats  counters: the larger; goal_met: either
 *   events       append-only, keyed by a client-generated id
 *
 * The word notebook (src/db/notebook.ts) stays on the device: its words'
 * schedules and answers are never pushed, so another device holds no
 * schedule for a word it has no text for.
 */

export type WireWord = {
  word_id: string;
  status: WordStatus;
  is_saved: boolean;
  saved_at: number | null;
  box: number;
  ease: number;
  interval_days: number;
  due_at: number | null;
  reps: number;
  lapses: number;
  last_grade: number | null;
  first_seen_at: number | null;
  last_seen_at: number | null;
  updated_at: number;
  /** Absent from a server that predates drills (migration 20261223000000). */
  drill?: Drill | null;
  drill_step?: number;
  rev?: number;
};

export type WireEvent = {
  id: string;
  word_id: string;
  grade: number;
  source: string;
  elapsed_ms: number | null;
  interval_before: number | null;
  interval_after: number | null;
  was_new: boolean;
  reviewed_at: number;
  day: string;
  rev?: number;
};

export type WireDay = {
  day: string;
  cards: number;
  new_learned: number;
  reviewed: number;
  correct: number;
  goal: number;
  goal_met: boolean;
  seconds_active: number;
  updated_at: number;
  rev?: number;
};

export type WireReport = {
  id: string;
  word_id: string;
  reason: string;
  note: string | null;
  created_at: number;
};

export const SYNC_TABLES = ['user_words', 'daily_stats', 'review_events'] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

// ─── Outgoing ────────────────────────────────────────────────────────────────

type WordRow = Omit<WireWord, 'is_saved'> & { is_saved: number };
type DayRow = Omit<WireDay, 'goal_met'> & { goal_met: number };
type EventRow = Omit<WireEvent, 'was_new'> & { was_new: number };

export function dirtyWords(sql: Sql, limit: number): WireWord[] {
  return sql
    .all<WordRow>(
      `SELECT word_id, status, is_saved, saved_at, box, ease, interval_days, due_at, reps, lapses,
              last_grade, first_seen_at, last_seen_at, updated_at, drill, drill_step
       FROM user_words WHERE dirty = 1 AND ${NOT_NOTEBOOK_ROW} ORDER BY updated_at LIMIT ?`,
      [limit],
    )
    .map((r) => ({ ...r, is_saved: r.is_saved === 1 }));
}

export function dirtyDays(sql: Sql, limit: number): WireDay[] {
  return sql
    .all<DayRow>(
      `SELECT day, cards, new_learned, reviewed, correct, goal, goal_met, seconds_active, updated_at
       FROM daily_stats WHERE dirty = 1 ORDER BY day LIMIT ?`,
      [limit],
    )
    .map((r) => ({ ...r, goal_met: r.goal_met === 1 }));
}

export function unsyncedEvents(sql: Sql, limit: number): WireEvent[] {
  return sql
    .all<EventRow>(
      `SELECT id, word_id, grade, source, elapsed_ms, interval_before, interval_after, was_new, reviewed_at, day
       FROM review_events WHERE synced = 0 AND ${NOT_NOTEBOOK_ROW} ORDER BY reviewed_at LIMIT ?`,
      [limit],
    )
    .map((r) => ({ ...r, was_new: r.was_new === 1 }));
}

export function unsyncedReports(sql: Sql, limit: number): WireReport[] {
  return sql
    .all<WireReport>(
      `SELECT id, word_id, reason, note, created_at FROM word_reports WHERE synced = 0 ORDER BY created_at LIMIT ?`,
      [limit],
    )
    .map((r) => ({ ...r }));
}

/**
 * Clears the flags of what was just pushed — but only for rows that haven't
 * changed again while the request was in flight; those go next time.
 */
export function markPushed(
  sql: Sql,
  pushed: { words: WireWord[]; days: WireDay[]; events: WireEvent[]; reports: WireReport[] },
): void {
  sql.transaction(() => {
    for (const w of pushed.words) {
      // A save doesn't move updated_at, so saved_at is compared too. IS: null-safe.
      sql.run(`UPDATE user_words SET dirty = 0 WHERE word_id = ? AND updated_at = ? AND saved_at IS ?`, [
        w.word_id,
        w.updated_at,
        w.saved_at,
      ]);
    }
    for (const d of pushed.days) {
      sql.run(`UPDATE daily_stats SET dirty = 0 WHERE day = ? AND updated_at = ?`, [d.day, d.updated_at]);
    }
    for (const e of pushed.events) {
      sql.run(`UPDATE review_events SET synced = 1 WHERE id = ?`, [e.id]);
    }
    for (const r of pushed.reports) {
      sql.run(`UPDATE word_reports SET synced = 1 WHERE id = ?`, [r.id]);
    }
  });
}

/** After signing in to an account, everything on this device goes up to it once. */
export function markAllForUpload(sql: Sql): void {
  sql.exec(
    `UPDATE user_words SET dirty = 1; UPDATE daily_stats SET dirty = 1;
     UPDATE review_events SET synced = 0; UPDATE word_reports SET synced = 0;`,
  );
}

// ─── Incoming ────────────────────────────────────────────────────────────────

/** Postgres keeps ease and intervals as `real`: 2.35 comes back as 2.3499999. */
function tidy(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function fromWire(r: WireWord): UserWord {
  return {
    wordId: r.word_id,
    status: r.status,
    isSaved: r.is_saved,
    savedAt: r.saved_at,
    box: r.box,
    ease: tidy(r.ease),
    intervalDays: tidy(r.interval_days),
    dueAt: r.due_at,
    reps: r.reps,
    lapses: r.lapses,
    lastGrade: r.last_grade as Grade | null,
    firstSeenAt: r.first_seen_at,
    lastSeenAt: r.last_seen_at,
    updatedAt: r.updated_at,
    drill: r.drill ?? null,
    drillStep: r.drill_step ?? 0,
  };
}

function earliest(a: number | null, b: number | null): number | null {
  if (a === null) {
    return b;
  }
  return b === null ? a : Math.min(a, b);
}

/** Merges one remote row into the local one; returns the result and whether this device still knows more. */
export function mergeWord(local: UserWord | null, remote: UserWord): { merged: UserWord; localAhead: boolean } {
  if (!local) {
    return { merged: remote, localAhead: false };
  }
  const scheduleFromRemote = remote.updatedAt > local.updatedAt;
  const savedFromRemote = (remote.savedAt ?? -1) > (local.savedAt ?? -1);
  const base = scheduleFromRemote ? remote : local;
  const merged: UserWord = {
    ...base,
    isSaved: savedFromRemote ? remote.isSaved : local.isSaved,
    savedAt: savedFromRemote ? remote.savedAt : local.savedAt,
    firstSeenAt: earliest(local.firstSeenAt, remote.firstSeenAt),
  };
  const localAhead =
    local.updatedAt > remote.updatedAt ||
    (local.savedAt ?? -1) > (remote.savedAt ?? -1) ||
    (local.firstSeenAt !== null && (remote.firstSeenAt === null || local.firstSeenAt < remote.firstSeenAt));
  return { merged, localAhead };
}

export function applyRemoteWords(sql: Sql, rows: readonly WireWord[]): number {
  let changed = 0;
  sql.transaction(() => {
    for (const row of rows) {
      const local = getUserWord(sql, row.word_id);
      const { merged, localAhead } = mergeWord(local, fromWire(row));
      writeUserWord(sql, merged, localAhead);
      changed += 1;
    }
  });
  return changed;
}

export function applyRemoteDays(sql: Sql, rows: readonly WireDay[]): number {
  sql.transaction(() => {
    for (const r of rows) {
      const local = sql.first<DayRow>(`SELECT * FROM daily_stats WHERE day = ?`, [r.day]);
      if (!local) {
        sql.run(
          `INSERT INTO daily_stats (day, cards, new_learned, reviewed, correct, goal, goal_met, seconds_active, updated_at, dirty)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
          [r.day, r.cards, r.new_learned, r.reviewed, r.correct, r.goal, r.goal_met ? 1 : 0, r.seconds_active, r.updated_at],
        );
        continue;
      }
      const newer = r.updated_at > local.updated_at ? r : null;
      const merged = {
        cards: Math.max(local.cards, r.cards),
        new_learned: Math.max(local.new_learned, r.new_learned),
        reviewed: Math.max(local.reviewed, r.reviewed),
        correct: Math.max(local.correct, r.correct),
        seconds_active: Math.max(local.seconds_active, r.seconds_active),
        goal_met: local.goal_met === 1 || r.goal_met,
        goal: newer ? r.goal : local.goal,
        updated_at: Math.max(local.updated_at, r.updated_at),
      };
      // This device still has something the server lacks: keep it queued.
      const localAhead =
        local.cards > r.cards ||
        local.new_learned > r.new_learned ||
        local.reviewed > r.reviewed ||
        local.correct > r.correct ||
        local.seconds_active > r.seconds_active ||
        (local.goal_met === 1 && !r.goal_met) ||
        local.updated_at > r.updated_at;
      sql.run(
        `UPDATE daily_stats SET cards = ?, new_learned = ?, reviewed = ?, correct = ?, goal = ?, goal_met = ?,
           seconds_active = ?, updated_at = ?, dirty = ? WHERE day = ?`,
        [
          merged.cards,
          merged.new_learned,
          merged.reviewed,
          merged.correct,
          merged.goal,
          merged.goal_met ? 1 : 0,
          merged.seconds_active,
          merged.updated_at,
          localAhead ? 1 : 0,
          r.day,
        ],
      );
    }
  });
  return rows.length;
}

export function applyRemoteEvents(sql: Sql, rows: readonly WireEvent[]): number {
  sql.transaction(() => {
    for (const e of rows) {
      sql.run(
        `INSERT OR IGNORE INTO review_events
           (id, word_id, grade, source, elapsed_ms, interval_before, interval_after, was_new, reviewed_at, day, synced)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          e.id,
          e.word_id,
          e.grade,
          e.source,
          e.elapsed_ms,
          e.interval_before,
          e.interval_after,
          e.was_new ? 1 : 0,
          e.reviewed_at,
          e.day,
        ],
      );
    }
  });
  return rows.length;
}

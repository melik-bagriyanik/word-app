import { dayKey } from '@/lib/date';
import {
  markLearned,
  NEW_STATE,
  resume,
  schedule,
  storyTap,
  suspend,
} from '@/srs/scheduler';
import type { Sql, SqlValue } from '@/db/sql';
import type { DayStats, Drill, Grade, ReviewSource, UserWord, WordStatus } from '@/types/srs';

/**
 * The learner's progress: every read and write of user_words, review_events
 * and daily_stats goes through here.
 *
 * Each function takes the database and a clock as arguments instead of
 * reaching for globals, which is what lets the test suite run them against an
 * in-memory SQLite with a fixed date. The app-facing wrappers in
 * src/db/index.ts supply the real ones and tell the UI that data changed.
 */

export type Clock = {
  now: () => number;
  /** A fresh, globally unique id (UUID v4 in the app). Events are keyed by it, which makes sync idempotent. */
  newId: () => string;
  /** The scheduler's interval jitter; Math.random unless a test or the demo seed needs repeatable runs. */
  random?: () => number;
};

// ─── Rows ─────────────────────────────────────────────────────────────────────

type UserWordRow = {
  word_id: string;
  status: string;
  is_saved: number;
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
  drill: string | null;
  drill_step: number;
};

type DayRow = {
  day: string;
  cards: number;
  new_learned: number;
  reviewed: number;
  correct: number;
  goal: number;
  goal_met: number;
  seconds_active: number;
};

const USER_WORD_COLUMNS =
  'word_id, status, is_saved, saved_at, box, ease, interval_days, due_at, reps, lapses, last_grade, first_seen_at, last_seen_at, updated_at, drill, drill_step';

function toUserWord(r: UserWordRow): UserWord {
  return {
    wordId: r.word_id,
    status: r.status as WordStatus,
    isSaved: r.is_saved === 1,
    savedAt: r.saved_at,
    box: r.box,
    ease: r.ease,
    intervalDays: r.interval_days,
    dueAt: r.due_at,
    reps: r.reps,
    lapses: r.lapses,
    lastGrade: r.last_grade as Grade | null,
    firstSeenAt: r.first_seen_at,
    lastSeenAt: r.last_seen_at,
    updatedAt: r.updated_at,
    drill: r.drill as Drill | null,
    drillStep: r.drill_step,
  };
}

function toDay(r: DayRow): DayStats {
  return {
    day: r.day,
    cards: r.cards,
    newLearned: r.new_learned,
    reviewed: r.reviewed,
    correct: r.correct,
    goal: r.goal,
    goalMet: r.goal_met === 1,
    secondsActive: r.seconds_active,
  };
}

/** A row for a word that has never been answered. */
export function blankUserWord(wordId: string, now: number): UserWord {
  return {
    ...NEW_STATE,
    wordId,
    isSaved: false,
    savedAt: null,
    firstSeenAt: null,
    lastSeenAt: null,
    updatedAt: now,
  };
}

export function emptyDay(day: string, goal: number): DayStats {
  return {
    day,
    cards: 0,
    newLearned: 0,
    reviewed: 0,
    correct: 0,
    goal,
    goalMet: false,
    secondsActive: 0,
  };
}

/** Upsert. `dirty` marks the row for the next sync push; rows written by a pull pass false. */
export function writeUserWord(sql: Sql, w: UserWord, dirty = true): void {
  const values: SqlValue[] = [
    w.wordId,
    w.status,
    w.isSaved ? 1 : 0,
    w.savedAt,
    w.box,
    w.ease,
    w.intervalDays,
    w.dueAt,
    w.reps,
    w.lapses,
    w.lastGrade,
    w.firstSeenAt,
    w.lastSeenAt,
    w.updatedAt,
    w.drill,
    w.drillStep,
    dirty ? 1 : 0,
  ];
  sql.run(
    `INSERT INTO user_words (${USER_WORD_COLUMNS}, dirty)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (word_id) DO UPDATE SET
       status = excluded.status, is_saved = excluded.is_saved, saved_at = excluded.saved_at,
       box = excluded.box, ease = excluded.ease, interval_days = excluded.interval_days,
       due_at = excluded.due_at, reps = excluded.reps, lapses = excluded.lapses,
       last_grade = excluded.last_grade, first_seen_at = excluded.first_seen_at,
       last_seen_at = excluded.last_seen_at, updated_at = excluded.updated_at,
       drill = excluded.drill, drill_step = excluded.drill_step, dirty = excluded.dirty`,
    values,
  );
}

export function writeDay(sql: Sql, d: DayStats, updatedAt: number, dirty = true): void {
  sql.run(
    `INSERT INTO daily_stats (day, cards, new_learned, reviewed, correct, goal, goal_met, seconds_active, updated_at, dirty)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (day) DO UPDATE SET
       cards = excluded.cards, new_learned = excluded.new_learned, reviewed = excluded.reviewed,
       correct = excluded.correct, goal = excluded.goal, goal_met = excluded.goal_met,
       seconds_active = excluded.seconds_active, updated_at = excluded.updated_at, dirty = excluded.dirty`,
    [
      d.day,
      d.cards,
      d.newLearned,
      d.reviewed,
      d.correct,
      d.goal,
      d.goalMet ? 1 : 0,
      d.secondsActive,
      updatedAt,
      dirty ? 1 : 0,
    ],
  );
}

// ─── Reads ────────────────────────────────────────────────────────────────────

export function getUserWord(sql: Sql, wordId: string): UserWord | null {
  const row = sql.first<UserWordRow>(
    `SELECT ${USER_WORD_COLUMNS} FROM user_words WHERE word_id = ?`,
    [wordId],
  );
  return row ? toUserWord(row) : null;
}

/** Every row, keyed by word id. Cheap: one row per word the learner has touched. */
export function getUserWordMap(sql: Sql): Map<string, UserWord> {
  const rows = sql.all<UserWordRow>(`SELECT ${USER_WORD_COLUMNS} FROM user_words`);
  return new Map(rows.map((r) => [r.word_id, toUserWord(r)]));
}

/** Words the learner has answered at least once (a saved-but-unanswered word is still new). */
export function seenWordIds(sql: Sql): Set<string> {
  const rows = sql.all<{ word_id: string }>(`SELECT word_id FROM user_words WHERE status <> 'new'`);
  return new Set(rows.map((r) => r.word_id));
}

/** Words due by `until`, earliest first. */
export function dueWordIds(sql: Sql, until: number, limit = 1000): string[] {
  return sql
    .all<{ word_id: string }>(
      `SELECT word_id FROM user_words
       WHERE status IN ('learning', 'review') AND due_at <= ?
       ORDER BY due_at, word_id LIMIT ?`,
      [until, limit],
    )
    .map((r) => r.word_id);
}

export function countDue(sql: Sql, until: number): number {
  return (
    sql.first<{ n: number }>(
      `SELECT COUNT(*) AS n FROM user_words WHERE status IN ('learning', 'review') AND due_at <= ?`,
      [until],
    )?.n ?? 0
  );
}

/** The next due date after `after`, for "next review" lines and the reminder. */
export function nextDueAt(sql: Sql, after: number): number | null {
  return (
    sql.first<{ due: number | null }>(
      `SELECT MIN(due_at) AS due FROM user_words WHERE status IN ('learning', 'review') AND due_at > ?`,
      [after],
    )?.due ?? null
  );
}

/**
 * "Bilmediklerim", which is also the story pool: words in the ten-day drill
 * that "Bilmiyorum" starts, and words whose most recent answer was a miss (a
 * tap in a story), hardest first (most lapses), then most recently seen. A
 * word leaves when its drill is over — the learning loop closing.
 */
export function strugglingWordIds(sql: Sql, limit = 1000): string[] {
  return sql
    .all<{ word_id: string }>(
      `SELECT word_id FROM user_words
       WHERE (last_grade = 0 OR drill = 'unknown') AND status NOT IN ('learned', 'suspended', 'new')
       ORDER BY lapses DESC, last_seen_at DESC, word_id LIMIT ?`,
      [limit],
    )
    .map((r) => r.word_id);
}

export function savedWords(sql: Sql): { wordId: string; savedAt: number }[] {
  return sql
    .all<{ word_id: string; saved_at: number | null }>(
      `SELECT word_id, saved_at FROM user_words WHERE is_saved = 1 ORDER BY saved_at DESC, word_id`,
    )
    .map((r) => ({ wordId: r.word_id, savedAt: r.saved_at ?? 0 }));
}

export function statusCounts(sql: Sql): Record<WordStatus, number> {
  const counts: Record<WordStatus, number> = {
    new: 0,
    learning: 0,
    review: 0,
    learned: 0,
    suspended: 0,
  };
  for (const r of sql.all<{ status: WordStatus; n: number }>(
    `SELECT status, COUNT(*) AS n FROM user_words GROUP BY status`,
  )) {
    counts[r.status] = r.n;
  }
  return counts;
}

export function getDay(sql: Sql, day: string): DayStats | null {
  const row = sql.first<DayRow>(`SELECT * FROM daily_stats WHERE day = ?`, [day]);
  return row ? toDay(row) : null;
}

/** Days in [from, to], oldest first. Days without activity are simply absent. */
export function listDays(sql: Sql, from: string, to: string): DayStats[] {
  return sql
    .all<DayRow>(`SELECT * FROM daily_stats WHERE day >= ? AND day <= ? ORDER BY day`, [from, to])
    .map(toDay);
}

export function goalDays(sql: Sql): string[] {
  return sql
    .all<{ day: string }>(`SELECT day FROM daily_stats WHERE goal_met = 1 ORDER BY day`)
    .map((r) => r.day);
}

/**
 * Recall rate on words seen before, since `since`. Placement and story taps
 * are excluded: neither is a real recall attempt.
 */
export function retention(sql: Sql, since: number): { reviews: number; correct: number } {
  const row = sql.first<{ reviews: number; correct: number | null }>(
    `SELECT COUNT(*) AS reviews, SUM(CASE WHEN grade >= 1 THEN 1 ELSE 0 END) AS correct
     FROM review_events
     WHERE was_new = 0 AND source IN ('deck', 'review') AND reviewed_at >= ?`,
    [since],
  );
  return { reviews: row?.reviews ?? 0, correct: row?.correct ?? 0 };
}

export function totals(sql: Sql): { answers: number; days: number; seconds: number } {
  const events = sql.first<{ n: number }>(
    `SELECT COUNT(*) AS n FROM review_events WHERE source IN ('deck', 'review')`,
  );
  const days = sql.first<{ n: number; s: number | null }>(
    `SELECT COUNT(*) AS n, SUM(seconds_active) AS s FROM daily_stats WHERE cards > 0`,
  );
  return { answers: events?.n ?? 0, days: days?.n ?? 0, seconds: days?.s ?? 0 };
}

// ─── Writes ───────────────────────────────────────────────────────────────────

export type AnswerInput = {
  wordId: string;
  grade: Grade;
  source: ReviewSource;
  /** Time the card was on screen before the answer — hesitation is a difficulty signal. */
  elapsedMs?: number;
  /** Today's goal, recorded on the day row. */
  dailyGoal: number;
};

/** Everything needed to take an answer back. */
export type UndoToken = {
  wordId: string;
  before: UserWord | null;
  dayBefore: DayStats | null;
  day: string;
  eventId: string;
};

export type AnswerResult = {
  word: UserWord;
  day: DayStats;
  undo: UndoToken;
  /** True on the answer that completed today's goal. */
  goalJustMet: boolean;
};

/** Time on a single card beyond this is someone who put the phone down, not studying. */
const MAX_COUNTED_MS = 60_000;

/**
 * One answer, as one transaction: schedule the word, append the event, bump
 * today's counters. Nothing here touches the network; the sync engine pushes
 * the dirty rows later.
 */
export function answer(sql: Sql, clock: Clock, input: AnswerInput): AnswerResult {
  let result: AnswerResult | undefined;

  sql.transaction(() => {
    const now = clock.now();
    const day = dayKey(now);
    const before = getUserWord(sql, input.wordId);
    const dayBefore = getDay(sql, day);
    const wasNew = before === null || before.status === 'new';

    const next = schedule(before ?? NEW_STATE, input.grade, now, clock.random);
    const word: UserWord = {
      ...(before ?? blankUserWord(input.wordId, now)),
      ...next,
      firstSeenAt: before?.firstSeenAt ?? now,
      lastSeenAt: now,
      updatedAt: now,
    };
    writeUserWord(sql, word);

    const counts = input.source === 'deck' || input.source === 'review';
    const firstToday =
      counts &&
      sql.first<{ hit: number }>(
        `SELECT 1 AS hit FROM review_events
         WHERE word_id = ? AND day = ? AND source IN ('deck', 'review') LIMIT 1`,
        [input.wordId, day],
      ) === null;

    const eventId = clock.newId();
    sql.run(
      `INSERT INTO review_events
         (id, word_id, grade, source, elapsed_ms, interval_before, interval_after, was_new, reviewed_at, day)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        eventId,
        input.wordId,
        input.grade,
        input.source,
        input.elapsedMs === undefined ? null : Math.round(input.elapsedMs),
        before?.intervalDays ?? 0,
        word.intervalDays,
        wasNew ? 1 : 0,
        now,
        day,
      ],
    );

    let dayAfter = dayBefore ?? emptyDay(day, input.dailyGoal);
    if (counts) {
      const cards = dayAfter.cards + (firstToday ? 1 : 0);
      dayAfter = {
        ...dayAfter,
        cards,
        newLearned: dayAfter.newLearned + (wasNew ? 1 : 0),
        reviewed: dayAfter.reviewed + (wasNew ? 0 : 1),
        correct: dayAfter.correct + (!wasNew && input.grade >= 1 ? 1 : 0),
        goal: input.dailyGoal,
        // Sticky: lowering the goal later, or an undo of an extra card, can't un-meet a day.
        goalMet: dayAfter.goalMet || cards >= input.dailyGoal,
        secondsActive:
          dayAfter.secondsActive +
          Math.round(Math.min(input.elapsedMs ?? 0, MAX_COUNTED_MS) / 1000),
      };
      writeDay(sql, dayAfter, now);
    }

    result = {
      word,
      day: dayAfter,
      undo: { wordId: input.wordId, before, dayBefore, day, eventId },
      goalJustMet: !(dayBefore?.goalMet ?? false) && dayAfter.goalMet,
    };
  });

  return result!;
}

/**
 * Reverses an answer: the word's schedule, the day's counters and the event.
 * The restored rows are written as fresh changes (new updated_at) rather than
 * deleted, so an undo that lands after a sync push still wins on the server.
 */
export function undoAnswer(sql: Sql, clock: Clock, token: UndoToken): void {
  sql.transaction(() => {
    const now = clock.now();
    writeUserWord(sql, { ...(token.before ?? blankUserWord(token.wordId, now)), updatedAt: now });
    const goal = token.dayBefore?.goal ?? getDay(sql, token.day)?.goal ?? 10;
    writeDay(sql, token.dayBefore ?? emptyDay(token.day, goal), now);
    sql.run(`DELETE FROM review_events WHERE id = ?`, [token.eventId]);
  });
}

/**
 * A tap on a highlighted word in a story. Only the first tap per word per
 * story counts, so reading a story twice doesn't punish a word twice.
 * Returns whether it counted.
 */
export function recordStoryTap(sql: Sql, clock: Clock, storyId: string, wordId: string): boolean {
  let counted = false;
  sql.transaction(() => {
    const now = clock.now();
    if (
      sql.first(`SELECT 1 AS hit FROM story_taps WHERE story_id = ? AND word_id = ?`, [
        storyId,
        wordId,
      ]) !== null
    ) {
      return;
    }
    sql.run(`INSERT INTO story_taps (story_id, word_id, tapped_at) VALUES (?, ?, ?)`, [
      storyId,
      wordId,
      now,
    ]);

    const before = getUserWord(sql, wordId);
    if (!before || before.status === 'new' || before.status === 'suspended') {
      return;
    }
    const next = storyTap(before, now);
    writeUserWord(sql, { ...before, ...next, updatedAt: now });
    sql.run(
      `INSERT INTO review_events
         (id, word_id, grade, source, elapsed_ms, interval_before, interval_after, was_new, reviewed_at, day)
       VALUES (?, ?, 0, 'story_tap', NULL, ?, ?, 0, ?, ?)`,
      [clock.newId(), wordId, before.intervalDays, next.intervalDays, now, dayKey(now)],
    );
    counted = true;
  });
  return counted;
}

/**
 * `savedAt` records when the flag last changed, for an unsave too: the sync
 * merges the flag by that time, separately from the schedule, so neither a
 * save nor an unsave is lost to a review made on another device meanwhile.
 */
export function setSaved(sql: Sql, clock: Clock, wordId: string, saved: boolean): void {
  sql.transaction(() => {
    const now = clock.now();
    // Saving is not a scheduling change, so updated_at stays put: otherwise a
    // save on a device that is behind would win last-write-wins in sync and
    // roll back a newer schedule. A row the save creates starts at 0,
    // "never scheduled", for the same reason.
    const before = getUserWord(sql, wordId) ?? blankUserWord(wordId, 0);
    writeUserWord(sql, { ...before, isSaved: saved, savedAt: now });
  });
}

export type StatusAction = 'learned' | 'suspend' | 'resume';

/** The row a status change replaced, for "Geri al". */
export type StatusUndo = { wordId: string; before: UserWord | null };

export function setStatus(sql: Sql, clock: Clock, wordId: string, action: StatusAction): StatusUndo {
  let undo: StatusUndo = { wordId, before: null };
  sql.transaction(() => {
    const now = clock.now();
    const before = getUserWord(sql, wordId);
    const base = before ?? blankUserWord(wordId, now);
    const next = action === 'learned' ? markLearned(base) : action === 'suspend' ? suspend(base) : resume(base);
    writeUserWord(sql, { ...base, ...next, updatedAt: now });
    undo = { wordId, before };
  });
  return undo;
}

/**
 * Puts back the row a status change replaced, drill and all. `resume` alone
 * can't: "Öğrendim" takes a word out of its drill, so the drill's day would
 * be lost. Written as a fresh change, like an answer's undo, so it wins in sync.
 */
export function undoStatus(sql: Sql, clock: Clock, token: StatusUndo): void {
  sql.transaction(() => {
    const now = clock.now();
    writeUserWord(sql, { ...(token.before ?? blankUserWord(token.wordId, now)), updatedAt: now });
  });
}

export function addWordReport(
  sql: Sql,
  clock: Clock,
  wordId: string,
  reason: string,
  note: string | null,
): void {
  sql.run(
    `INSERT INTO word_reports (id, word_id, reason, note, created_at) VALUES (?, ?, ?, ?, ?)`,
    [clock.newId(), wordId, reason, note, clock.now()],
  );
}

/**
 * Brings over progress from the pre-database version of the app, which kept
 * "Biliyorum"/"Öğreneceğim" answers in AsyncStorage. Each answer becomes the
 * schedule it would have produced; no events or day counters are invented,
 * since the original dates are unknown.
 */
export function importLegacyAnswers(
  sql: Sql,
  clock: Clock,
  answers: Record<string, 'known' | 'unknown'>,
): number {
  let imported = 0;
  sql.transaction(() => {
    const now = clock.now();
    for (const [wordId, kind] of Object.entries(answers)) {
      if (getUserWord(sql, wordId)) {
        continue;
      }
      const next = schedule(NEW_STATE, kind === 'known' ? 2 : 0, now, clock.random);
      writeUserWord(sql, {
        ...blankUserWord(wordId, now),
        ...next,
        firstSeenAt: now,
        lastSeenAt: now,
      });
      imported += 1;
    }
  });
  return imported;
}

export function getKv(sql: Sql, key: string): string | null {
  return sql.first<{ value: string }>(`SELECT value FROM kv WHERE key = ?`, [key])?.value ?? null;
}

export function setKv(sql: Sql, key: string, value: string): void {
  sql.run(
    `INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [key, value],
  );
}

/** "Verilerimi sıfırla": every trace of progress, gone, the word notebook included. */
export function resetProgress(sql: Sql): void {
  sql.transaction(() => {
    sql.exec(
      `DELETE FROM user_words; DELETE FROM review_events; DELETE FROM daily_stats;
       DELETE FROM story_taps; DELETE FROM word_reports; DELETE FROM kv; DELETE FROM notebook;`,
    );
  });
}

// ─── Browsing reads (saved list, categories, statistics) ─────────────────────

/** Saved words with their schedules, most recently saved first. */
export function savedUserWords(sql: Sql): UserWord[] {
  return sql
    .all<UserWordRow>(
      `SELECT ${USER_WORD_COLUMNS} FROM user_words WHERE is_saved = 1 ORDER BY saved_at DESC, word_id`,
    )
    .map(toUserWord);
}

/** The status of every word the learner has touched. A word that is absent is new. */
export function wordStatuses(sql: Sql): Map<string, WordStatus> {
  const rows = sql.all<{ word_id: string; status: WordStatus }>(`SELECT word_id, status FROM user_words`);
  return new Map(rows.map((r) => [r.word_id, r.status]));
}

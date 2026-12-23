import { getSql, notifyDataChanged } from '@/db';
import { getKv, setKv } from '@/db/progress';
import { logError } from '@/lib/logger';
import { currentSession, ensureSession } from '@/services/auth';
import { supabase } from '@/services/supabase';
import { getSettings, useSettingsStore } from '@/store';
import { DAILY_GOALS, LEARNER_LEVELS, REASONS, type Reason } from '@/store/useSettingsStore';
import {
  applyRemoteDays,
  applyRemoteEvents,
  applyRemoteWords,
  dirtyDays,
  dirtyWords,
  markAllForUpload,
  markPushed,
  SYNC_TABLES,
  type SyncTable,
  type WireDay,
  type WireEvent,
  type WireWord,
  unsyncedEvents,
  unsyncedReports,
} from '@/sync/local';
import type { CefrLevel } from '@/types/word';

/**
 * Offline-first sync (plan §5). SQLite on the phone is the truth while
 * offline; this pushes what changed through the push_progress() RPC, which
 * owns the merge rules, then pulls whatever other devices wrote since the
 * last pull, by the server's `rev` counter. Called on launch, when the app
 * comes to the foreground and when it leaves it, and after signing in.
 *
 * Every step is idempotent: a push that fails halfway is simply repeated.
 */

/** push_progress() takes at most 2000 rows per array. */
const PUSH_BATCH = 500;
const PULL_PAGE = 500;
/** A safety stop for a device that keeps writing while it syncs. */
const MAX_ROUNDS = 40;

const COLUMNS: Record<SyncTable, string> = {
  user_words:
    'word_id,status,is_saved,saved_at,box,ease,interval_days,due_at,reps,lapses,last_grade,first_seen_at,last_seen_at,updated_at,drill,drill_step,rev',
  daily_stats: 'day,cards,new_learned,reviewed,correct,goal,goal_met,seconds_active,updated_at,rev',
  review_events: 'id,word_id,grade,source,elapsed_ms,interval_before,interval_after,was_new,reviewed_at,day,rev',
};

const KEY_USER = 'sync:user';
const KEY_LAST = 'sync:last';
const KEY_PROFILE = 'sync:profile';
const cursorKey = (table: SyncTable) => `sync:rev:${table}`;

export type SyncResult =
  | { ok: true; pushed: number; pulled: number }
  | { ok: false; reason: 'unconfigured' | 'signed-out' | 'failed' };

let running: Promise<SyncResult> | null = null;
let queued = false;

/** Runs a sync, or joins the one in progress (and runs once more after it). */
export function syncNow(): Promise<SyncResult> {
  if (running) {
    queued = true;
    return running;
  }
  running = (async () => {
    let result: SyncResult;
    do {
      queued = false;
      result = await syncOnce();
    } while (queued && result.ok);
    return result;
  })().finally(() => {
    running = null;
  });
  return running;
}

export function lastSyncedAt(): number | null {
  const value = getKv(getSql(), KEY_LAST);
  return value === null ? null : Number(value);
}

async function syncOnce(): Promise<SyncResult> {
  if (!supabase) {
    return { ok: false, reason: 'unconfigured' };
  }
  const session = currentSession() ?? (await ensureSession());
  if (!session) {
    return { ok: false, reason: 'signed-out' };
  }
  try {
    const switched = adoptUser(session.user.id);
    if (switched) {
      await pullProfile(session.user.id);
    }
    const pushed = await push();
    const pulled = await pull(session.user.id);
    await pushProfile(session.user.id);
    setKv(getSql(), KEY_LAST, String(Date.now()));
    if (pulled > 0) {
      notifyDataChanged();
    }
    return { ok: true, pushed, pulled };
  } catch (error) {
    logError(error, { where: 'sync' });
    return { ok: false, reason: 'failed' };
  }
}

/**
 * The database holds one user's progress. When the signed-in user changes
 * (first sync, or signing in to an existing account), everything here goes
 * up to the new user once and everything there comes down: a merge, by the
 * same rules as any other sync.
 */
function adoptUser(userId: string): boolean {
  const sql = getSql();
  if (getKv(sql, KEY_USER) === userId) {
    return false;
  }
  sql.transaction(() => {
    markAllForUpload(sql);
    for (const table of SYNC_TABLES) {
      setKv(sql, cursorKey(table), '0');
    }
    setKv(sql, KEY_PROFILE, '');
    setKv(sql, KEY_USER, userId);
  });
  return true;
}

async function push(): Promise<number> {
  const client = supabase!;
  const sql = getSql();
  let total = 0;
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const batch = {
      words: dirtyWords(sql, PUSH_BATCH),
      days: dirtyDays(sql, PUSH_BATCH),
      events: unsyncedEvents(sql, PUSH_BATCH),
      reports: unsyncedReports(sql, PUSH_BATCH),
    };
    const size = batch.words.length + batch.days.length + batch.events.length + batch.reports.length;
    if (size === 0) {
      break;
    }
    const { error } = await client.rpc('push_progress', {
      p_words: batch.words,
      p_events: batch.events,
      p_days: batch.days,
      p_reports: batch.reports,
    });
    if (error) {
      throw new Error(`push_progress: ${error.message}`);
    }
    markPushed(sql, batch);
    total += size;
    const full = Math.max(batch.words.length, batch.days.length, batch.events.length, batch.reports.length);
    if (full < PUSH_BATCH) {
      break;
    }
  }
  return total;
}

async function pull(userId: string): Promise<number> {
  const client = supabase!;
  const sql = getSql();
  let total = 0;
  for (const table of SYNC_TABLES) {
    let cursor = Number(getKv(sql, cursorKey(table)) ?? '0');
    for (let page = 0; page < MAX_ROUNDS; page += 1) {
      const { data, error } = await client
        .from(table)
        .select(COLUMNS[table])
        .eq('user_id', userId)
        .gt('rev', cursor)
        .order('rev', { ascending: true })
        .limit(PULL_PAGE);
      if (error) {
        throw new Error(`pull ${table}: ${error.message}`);
      }
      const rows = (data ?? []) as unknown as ({ rev: number } & Record<string, unknown>)[];
      if (rows.length === 0) {
        break;
      }
      sql.transaction(() => {
        if (table === 'user_words') {
          applyRemoteWords(sql, rows as unknown as WireWord[]);
        } else if (table === 'daily_stats') {
          applyRemoteDays(sql, rows as unknown as WireDay[]);
        } else {
          applyRemoteEvents(sql, rows as unknown as WireEvent[]);
        }
        cursor = rows[rows.length - 1]!.rev;
        setKv(sql, cursorKey(table), String(cursor));
      });
      total += rows.length;
      if (rows.length < PULL_PAGE) {
        break;
      }
    }
  }
  return total;
}

// ─── Profile ─────────────────────────────────────────────────────────────────

type ProfileRow = {
  cefr_level: CefrLevel;
  daily_goal: number;
  goals: string[];
  reminder_time: string | null;
  timezone: string;
};

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul';
  } catch {
    return 'Europe/Istanbul';
  }
}

function localProfile(): ProfileRow {
  const s = getSettings();
  return {
    cefr_level: s.level,
    daily_goal: s.dailyGoal,
    goals: [...s.reasons],
    reminder_time: s.reminderTime,
    // The server rolls the story quota over at the learner's midnight.
    timezone: deviceTimeZone(),
  };
}

/** Sends level, goal and reminder when they changed since the last send. */
async function pushProfile(userId: string): Promise<void> {
  const sql = getSql();
  const profile = localProfile();
  const fingerprint = JSON.stringify(profile);
  if (getKv(sql, KEY_PROFILE) === fingerprint) {
    return;
  }
  const { error } = await supabase!
    .from('profiles')
    .upsert({ id: userId, ...profile, updated_at: Date.now() }, { onConflict: 'id' });
  if (error) {
    // Not worth failing the whole sync for; it is retried next time.
    logError(error, { where: 'sync.pushProfile' });
    return;
  }
  setKv(sql, KEY_PROFILE, fingerprint);
}

/**
 * On a device that just signed in to an existing account, the account's
 * level and goal replace the ones picked during this device's onboarding.
 * The reminder stays: it is a per-device notification.
 */
async function pullProfile(userId: string): Promise<void> {
  const { data, error } = await supabase!
    .from('profiles')
    .select('cefr_level,daily_goal,goals')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) {
    return;
  }
  const row = data as Pick<ProfileRow, 'cefr_level' | 'daily_goal' | 'goals'>;
  const local = getSettings();
  const level = LEARNER_LEVELS.includes(row.cefr_level) ? row.cefr_level : local.level;
  const dailyGoal = DAILY_GOALS.find((g) => g === row.daily_goal) ?? local.dailyGoal;
  const remote = row.goals.filter((g): g is Reason => (REASONS as readonly string[]).includes(g));
  useSettingsStore.getState().update({ level, dailyGoal, reasons: remote.length > 0 ? remote : local.reasons });
}

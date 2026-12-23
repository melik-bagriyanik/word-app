import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';

/**
 * The Supabase migrations, run for real on PGlite (Postgres compiled to
 * WASM), in order, under the same roles and claims the hosted API uses.
 * Proves the RLS boundaries and the push_progress merge rules without a
 * Docker stack.
 */

const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../supabase/migrations');
const MIGRATIONS = readdirSync(MIGRATIONS_DIR)
  .filter((name) => name.endsWith('.sql'))
  .sort()
  .map((name) => path.join(MIGRATIONS_DIR, name));

// What a Supabase project provides before any migration runs: the API roles,
// an auth schema with users and auth.uid(), and default privileges that hand
// every new public object to the API roles (RLS and the migration's revokes
// decide the rest).
const SUPABASE_STUB = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;

  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;

  create table auth.users (
    id uuid primary key,
    email text,
    is_anonymous boolean not null default false
  );

  create function auth.uid() returns uuid language sql stable as $$
    select coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    )::uuid
  $$;

  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

let db: PGlite;
let userCount = 0;

type Row = Record<string, unknown>;

/** A fresh user, so tests never see each other's rows. */
async function newUser(): Promise<string> {
  userCount += 1;
  const id = `00000000-0000-4000-8000-${String(userCount).padStart(12, '0')}`;
  await db.query('insert into auth.users (id) values ($1)', [id]);
  return id;
}

/** Runs `fn` the way PostgREST would for a request carrying this user's JWT. */
async function as<T>(user: string | null, fn: () => Promise<T>, role = 'authenticated'): Promise<T> {
  const claims = user ? JSON.stringify({ sub: user, role }) : '';
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
  await db.exec(`set role ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
    await db.query(`select set_config('request.jwt.claims', '', false)`);
  }
}

/** bigint columns come back as BigInt; the app works in plain numbers. */
function plain(row: Row): Row {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v]));
}

async function rows(query: string, params: unknown[] = []): Promise<Row[]> {
  return (await db.query<Row>(query, params)).rows.map(plain);
}

async function one(query: string, params: unknown[] = []): Promise<Row> {
  const [row] = await rows(query, params);
  assert.ok(row, `no row for: ${query}`);
  return row;
}

type Payload = { words?: Row[]; events?: Row[]; days?: Row[]; reports?: Row[] };

function pushAs(user: string | null, payload: Payload): Promise<Row> {
  return as(user, async () => {
    const result = await db.query<{ r: Row }>(
      'select public.push_progress($1::jsonb, $2::jsonb, $3::jsonb, $4::jsonb) as r',
      [
        JSON.stringify(payload.words ?? []),
        JSON.stringify(payload.events ?? []),
        JSON.stringify(payload.days ?? []),
        JSON.stringify(payload.reports ?? []),
      ],
    );
    return result.rows[0]!.r;
  });
}

function word(wordId: string, over: Row = {}): Row {
  return {
    word_id: wordId,
    status: 'learning',
    is_saved: false,
    saved_at: null,
    box: 1,
    ease: 2.5,
    interval_days: 1,
    due_at: 86_400_000,
    reps: 1,
    lapses: 0,
    last_grade: 2,
    first_seen_at: 100,
    last_seen_at: 100,
    updated_at: 100,
    ...over,
  };
}

let eventCount = 0;
function event(wordId: string, over: Row = {}): Row {
  eventCount += 1;
  return {
    id: `10000000-0000-4000-8000-${String(eventCount).padStart(12, '0')}`,
    word_id: wordId,
    grade: 2,
    source: 'deck',
    elapsed_ms: 3200,
    interval_before: 0,
    interval_after: 1,
    was_new: true,
    reviewed_at: 100,
    day: '2026-03-10',
    ...over,
  };
}

function dayRow(day: string, over: Row = {}): Row {
  return {
    day,
    cards: 0,
    new_learned: 0,
    reviewed: 0,
    correct: 0,
    goal: 10,
    goal_met: false,
    seconds_active: 0,
    updated_at: 100,
    ...over,
  };
}

const wordOf = (user: string, wordId: string) =>
  one('select * from public.user_words where user_id = $1 and word_id = $2', [user, wordId]);

before(async () => {
  db = await PGlite.create();
  await db.exec(SUPABASE_STUB);
  for (const file of MIGRATIONS) {
    await db.exec(readFileSync(file, 'utf8'));
  }
});

after(async () => {
  await db.close();
});

describe('row level security', () => {
  it('lets a user read only their own progress', async () => {
    const a = await newUser();
    const b = await newUser();
    await pushAs(a, { words: [word('apple')], events: [event('apple')], days: [dayRow('2026-03-10', { cards: 1 })] });
    await pushAs(b, { words: [word('bread')], events: [event('bread')], days: [dayRow('2026-03-10', { cards: 2 })] });

    await as(a, async () => {
      assert.deepEqual(await rows('select word_id from public.user_words'), [{ word_id: 'apple' }]);
      assert.deepEqual(await rows('select word_id from public.review_events'), [{ word_id: 'apple' }]);
      assert.deepEqual(await rows('select cards from public.daily_stats'), [{ cards: 1 }]);
      assert.deepEqual(await rows('select count(*)::int as n from public.user_words where user_id = $1', [b]), [
        { n: 0 },
      ]);
    });
  });

  it('gives clients no direct write path, and no view of the story cache', async () => {
    const a = await newUser();
    const b = await newUser();
    await pushAs(b, { words: [word('bread')] });

    await as(a, async () => {
      await assert.rejects(
        db.query(`insert into public.user_words (user_id, word_id, updated_at, rev) values ($1, 'x', 1, 1)`, [b]),
        /permission denied/,
      );
      await assert.rejects(db.query('update public.user_words set box = 7'), /permission denied/);
      await assert.rejects(db.query('delete from public.daily_stats'), /permission denied/);
      await assert.rejects(db.query('select * from public.stories'), /permission denied/);
      await assert.rejects(
        db.query(`insert into public.ai_usage (user_id, kind) values ($1, 'story')`, [a]),
        /permission denied/,
      );
    });
    assert.equal((await wordOf(b, 'bread')).box, 1);
  });

  it('never takes the user from the payload', async () => {
    const a = await newUser();
    const b = await newUser();
    await pushAs(a, { words: [{ ...word('stolen'), user_id: b }] });
    assert.deepEqual(await rows('select user_id from public.user_words where word_id = $1', ['stolen']), [
      { user_id: a },
    ]);
  });

  it('keeps anonymous callers out entirely', async () => {
    await as(
      null,
      async () => {
        await assert.rejects(db.query('select * from public.user_words'), /permission denied/);
        await assert.rejects(db.query('select public.push_progress()'), /permission denied/);
        await assert.rejects(db.query('select public.delete_account()'), /permission denied/);
        await assert.rejects(db.query('select public.story_quota()'), /permission denied/);
      },
      'anon',
    );
  });

  it('lets a user manage only their own profile', async () => {
    const a = await newUser();
    const b = await newUser();
    await as(b, () => db.query(`insert into public.profiles (id, cefr_level) values ($1, 'B2')`, [b]));

    await as(a, async () => {
      await db.query(
        `insert into public.profiles (id, cefr_level, daily_goal, updated_at) values ($1, 'B1', 20, 5)
         on conflict (id) do update set cefr_level = excluded.cefr_level, daily_goal = excluded.daily_goal,
           updated_at = excluded.updated_at`,
        [a],
      );
      await assert.rejects(
        db.query(`insert into public.profiles (id) values ($1)`, [b]),
        /row-level security/,
      );
      assert.deepEqual(await rows('select id, cefr_level, daily_goal from public.profiles'), [
        { id: a, cefr_level: 'B1', daily_goal: 20 },
      ]);
    });
  });
});

describe('push_progress', () => {
  it('needs a signed-in user', async () => {
    await assert.rejects(pushAs(null, { words: [word('x')] }), /not signed in/);
  });

  it('merges the schedule last-write-wins on updated_at', async () => {
    const u = await newUser();
    await pushAs(u, { words: [word('habit', { box: 1, updated_at: 1000 })] });
    await pushAs(u, { words: [word('habit', { box: 5, status: 'learned', updated_at: 900 })] });
    let row = await wordOf(u, 'habit');
    assert.equal(row.box, 1, 'an older schedule arriving late is ignored');
    assert.equal(row.updated_at, 1000);

    await pushAs(u, { words: [word('habit', { box: 3, status: 'review', due_at: 555, updated_at: 1100 })] });
    row = await wordOf(u, 'habit');
    assert.deepEqual([row.box, row.status, row.due_at, row.updated_at], [3, 'review', 555, 1100]);
  });

  it('carries a drill with the rest of the schedule', async () => {
    const u = await newUser();
    await pushAs(u, { words: [word('storm', { drill: 'unknown', drill_step: 2, updated_at: 1000 })] });
    let row = await wordOf(u, 'storm');
    assert.deepEqual([row.drill, row.drill_step], ['unknown', 2]);

    // An older copy, from a device that hasn't seen the drill, changes nothing.
    await pushAs(u, { words: [word('storm', { updated_at: 900 })] });
    row = await wordOf(u, 'storm');
    assert.deepEqual([row.drill, row.drill_step], ['unknown', 2]);

    // A newer schedule from an app that predates drills sends no drill fields at all.
    await pushAs(u, { words: [word('storm', { box: 3, status: 'review', updated_at: 1100 })] });
    row = await wordOf(u, 'storm');
    assert.deepEqual([row.drill, row.drill_step, row.box], [null, 0, 3]);
  });

  it('refuses a drill it does not know', async () => {
    const u = await newUser();
    await assert.rejects(pushAs(u, { words: [word('storm', { drill: 'weekly', updated_at: 100 })] }), /check/);
  });

  it('merges the saved flag on saved_at, independently of the schedule', async () => {
    const u = await newUser();
    // Device X saves the word.
    await pushAs(u, { words: [word('curious', { box: 0, is_saved: true, saved_at: 500, updated_at: 500 })] });
    // Device Y never saw the save, and later reviews the word.
    await pushAs(u, { words: [word('curious', { box: 2, is_saved: false, saved_at: null, updated_at: 900 })] });
    let row = await wordOf(u, 'curious');
    assert.equal(row.box, 2, 'the newer review wins the schedule');
    assert.equal(row.is_saved, true, 'and the save is not lost');
    assert.equal(row.saved_at, 500);

    // Device X, still on its old schedule, unsaves.
    await pushAs(u, { words: [word('curious', { box: 0, is_saved: false, saved_at: 1000, updated_at: 500 })] });
    row = await wordOf(u, 'curious');
    assert.equal(row.is_saved, false, 'the unsave propagates');
    assert.equal(row.saved_at, 1000);
    assert.equal(row.box, 2, 'without rolling back the newer schedule');
  });

  it('keeps the earliest first_seen_at', async () => {
    const u = await newUser();
    await pushAs(u, { words: [word('bridge', { first_seen_at: 300, updated_at: 300 })] });
    await pushAs(u, { words: [word('bridge', { first_seen_at: 200, updated_at: 100 })] });
    await pushAs(u, { words: [word('bridge', { first_seen_at: null, updated_at: 400 })] });
    await pushAs(u, { words: [word('bridge', { first_seen_at: 400, updated_at: 500 })] });
    assert.equal((await wordOf(u, 'bridge')).first_seen_at, 200);
  });

  it('keeps the newest copy of a word sent twice in one batch', async () => {
    const u = await newUser();
    await pushAs(u, { words: [word('twice', { box: 1, updated_at: 100 }), word('twice', { box: 2, updated_at: 200 })] });
    const row = await wordOf(u, 'twice');
    assert.deepEqual([row.box, row.updated_at], [2, 200]);
  });

  it('inserts each event once, however often it is pushed', async () => {
    const u = await newUser();
    const e1 = event('storm');
    const e2 = event('storm', { grade: 0 });
    await pushAs(u, { events: [e1, e2] });
    const before1 = await one('select rev from public.review_events where id = $1', [e1.id]);
    await pushAs(u, { events: [e1, e2, event('storm')] });

    assert.deepEqual(await rows('select count(*)::int as n from public.review_events where user_id = $1', [u]), [
      { n: 3 },
    ]);
    assert.deepEqual(await one('select rev from public.review_events where id = $1', [e1.id]), before1);
  });

  it('clamps an absurd elapsed time instead of failing the whole push', async () => {
    const u = await newUser();
    const e = event('slow', { elapsed_ms: 5_000_000_000 });
    await pushAs(u, { events: [e] });
    assert.equal((await one('select elapsed_ms from public.review_events where id = $1', [e.id])).elapsed_ms, 2147483647);
  });

  it('merges a day by the larger counters, either goal_met, and the newer goal', async () => {
    const u = await newUser();
    const day = '2026-03-10';
    await pushAs(u, {
      days: [
        dayRow(day, { cards: 5, new_learned: 3, reviewed: 2, correct: 1, goal: 10, seconds_active: 100, updated_at: 1000 }),
      ],
    });
    await pushAs(u, {
      days: [
        dayRow(day, {
          cards: 3,
          new_learned: 4,
          reviewed: 1,
          correct: 1,
          goal: 20,
          goal_met: true,
          seconds_active: 50,
          updated_at: 900,
        }),
      ],
    });
    const row = await one(
      `select cards, new_learned, reviewed, correct, goal, goal_met, seconds_active, updated_at
       from public.daily_stats where user_id = $1 and day = $2`,
      [u, day],
    );
    assert.deepEqual(row, {
      cards: 5,
      new_learned: 4,
      reviewed: 2,
      correct: 1,
      goal: 10,
      goal_met: true,
      seconds_active: 100,
      updated_at: 1000,
    });
  });

  it('stores reports once', async () => {
    const u = await newUser();
    const report = {
      id: '20000000-0000-4000-8000-000000000001',
      word_id: 'reluctant',
      reason: 'wrong_meaning',
      note: 'Anlam yanlış',
      created_at: 100,
    };
    assert.deepEqual(await pushAs(u, { reports: [report] }), { words: 0, events: 0, days: 0, reports: 1 });
    await pushAs(u, { reports: [report] });
    assert.deepEqual(await rows('select count(*)::int as n from public.word_reports where user_id = $1', [u]), [
      { n: 1 },
    ]);
  });

  it('rejects more than 2000 rows per array, and anything but arrays', async () => {
    const u = await newUser();
    const many = (n: number) => Array.from({ length: n }, (_, i) => word(`w${i}`));
    await assert.rejects(pushAs(u, { words: many(2001) }), /at most 2000 rows/);
    assert.deepEqual(await pushAs(u, { words: many(2000) }), { words: 2000, events: 0, days: 0, reports: 0 });
    await assert.rejects(
      as(u, () => db.query(`select public.push_progress('{"a": 1}'::jsonb)`)),
      /must be a JSON array/,
    );
  });
});

describe('pulling by rev', () => {
  it('numbers every change, and a pull past a cursor sees only newer rows', async () => {
    const u = await newUser();
    await pushAs(u, { words: [word('first', { updated_at: 100 })] });
    const r1 = (await wordOf(u, 'first')).rev as number;
    await pushAs(u, { words: [word('second', { updated_at: 100 })] });
    const r2 = (await wordOf(u, 'second')).rev as number;
    assert.ok(r2 > r1);

    const pulled = await as(u, () =>
      rows('select word_id from public.user_words where rev > $1 order by rev limit 500', [r1]),
    );
    assert.deepEqual(pulled, [{ word_id: 'second' }]);

    await pushAs(u, { words: [word('first', { updated_at: 100 })] });
    assert.equal((await wordOf(u, 'first')).rev, r1, 'a re-push of known data changes nothing');

    await pushAs(u, { words: [word('first', { box: 2, updated_at: 200 })] });
    assert.ok(((await wordOf(u, 'first')).rev as number) > r2, 'a real change gets a new number');
  });
});

describe('story_quota', () => {
  const dayStart = (tz: string) =>
    `(date_trunc('day', now() at time zone '${tz}') at time zone '${tz}')`;

  it('counts generated stories since local midnight; cache hits and other kinds are free', async () => {
    const u = await newUser();
    const tz = 'America/New_York';
    await as(u, () => db.query(`insert into public.profiles (id, timezone) values ($1, $2)`, [u, tz]));
    await db.query(
      `insert into public.ai_usage (user_id, kind, cache_hit, created_at) values
         ($1, 'story', false, ${dayStart(tz)} + interval '1 minute'),
         ($1, 'story', false, ${dayStart(tz)} + interval '2 minutes'),
         ($1, 'story', true, now()),
         ($1, 'explain', false, now()),
         ($1, 'story', false, ${dayStart(tz)} - interval '1 minute')`,
      [u],
    );

    const quota = await as(u, async () => (await one('select public.story_quota() as q')).q as Row);
    const expectedReset = await one(
      `select (extract(epoch from ((date_trunc('day', now() at time zone '${tz}') + interval '1 day')
         at time zone '${tz}')) * 1000)::bigint as ms`,
    );
    assert.deepEqual(quota, { limit: 3, used: 2, remaining: 1, resets_at: expectedReset.ms });
  });

  it('uses Istanbul time without a profile, and never goes below zero', async () => {
    const u = await newUser();
    const tz = 'Europe/Istanbul';
    await db.query(
      `insert into public.ai_usage (user_id, kind, created_at)
       select $1, 'story', ${dayStart(tz)} + interval '1 minute' from generate_series(1, 4)`,
      [u],
    );
    await db.query(
      `insert into public.ai_usage (user_id, kind, created_at) values ($1, 'story', ${dayStart(tz)} - interval '1 minute')`,
      [u],
    );
    const quota = await as(u, async () => (await one('select public.story_quota() as q')).q as Row);
    assert.equal(quota.used, 4);
    assert.equal(quota.remaining, 0);
  });
});

describe('profiles', () => {
  it('reject a time zone Postgres does not know', async () => {
    const u = await newUser();
    await assert.rejects(
      as(u, () => db.query(`insert into public.profiles (id, timezone) values ($1, 'Mars/Olympus')`, [u])),
      /check constraint/,
    );
  });

  it('drop an older edit that arrives after a newer one', async () => {
    const u = await newUser();
    await as(u, async () => {
      await db.query(`insert into public.profiles (id, daily_goal, updated_at) values ($1, 20, 200)`, [u]);
      await db.query(`update public.profiles set daily_goal = 5, updated_at = 100 where id = $1`, [u]);
      assert.equal((await one('select daily_goal from public.profiles')).daily_goal, 20);
      await db.query(`update public.profiles set daily_goal = 5, updated_at = 300 where id = $1`, [u]);
      assert.equal((await one('select daily_goal from public.profiles')).daily_goal, 5);
    });
  });
});

describe('delete_account', () => {
  it('removes every row of the user and keeps the shared story cache', async () => {
    const u = await newUser();
    await as(u, () => db.query(`insert into public.profiles (id) values ($1)`, [u]));
    await pushAs(u, {
      words: [word('gone')],
      events: [event('gone')],
      days: [dayRow('2026-03-10', { cards: 1 })],
      reports: [{ id: '20000000-0000-4000-8000-000000000099', word_id: 'gone', reason: 'other', note: null, created_at: 1 }],
    });
    await db.query(`insert into public.ai_usage (user_id, kind) values ($1, 'story')`, [u]);
    await db.query(
      `insert into public.stories (user_id, cache_key, level, length, word_ids, title, title_tr, paragraphs)
       values ($1, 'key-delete-test', 'B1', 'short', '{gone}', 'T', 'B', '[]'::jsonb)`,
      [u],
    );

    await as(u, () => db.query('select public.delete_account()'));

    for (const table of ['user_words', 'review_events', 'daily_stats', 'word_reports', 'ai_usage']) {
      assert.deepEqual(
        await rows(`select count(*)::int as n from public.${table} where user_id = $1`, [u]),
        [{ n: 0 }],
        table,
      );
    }
    assert.deepEqual(await rows('select count(*)::int as n from public.profiles where id = $1', [u]), [{ n: 0 }]);
    assert.deepEqual(await rows('select count(*)::int as n from auth.users where id = $1', [u]), [{ n: 0 }]);
    assert.deepEqual(await rows(`select user_id from public.stories where cache_key = 'key-delete-test'`), [
      { user_id: null },
    ]);
  });
});

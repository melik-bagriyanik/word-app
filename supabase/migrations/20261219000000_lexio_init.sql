-- Lexio — initial schema (plan §4): the server half of an offline-first app.
--
-- The phone is the source of truth while it is offline: every answer is a
-- local SQLite transaction (src/db/progress.ts). These tables are where a
-- learner's rows meet when they sign in on a second device, plus the story
-- cache and the AI quota.
--
--   profiles       one row per user: level, goal, reminder, time zone
--   user_words     SRS state, mirroring the local table column for column
--   review_events  append-only answer log, the training set for FSRS (plan §10)
--   daily_stats    per-day counters behind the goal ring, streak and heatmap
--   word_reports   "kelime bildir" reports
--   stories        generated stories, shared across users by content hash
--   ai_usage       one row per story request: quota and cost attribution
--
-- Conventions
--   * Client timestamps are epoch milliseconds in bigint columns, exactly as
--     the app stores them. Last-write-wins compares them as they are; nothing
--     is converted, so nothing can drift in a round trip.
--   * Word ids are text: the corpus ships inside the app (src/data), so there
--     is no words table to reference.
--   * rev is a server-assigned, increasing number on every row the app pulls.
--     A device asks for "rows with rev > my cursor", so client clocks never
--     decide what gets pulled.
--   * Clients read their own rows through PostgREST under RLS and write only
--     through push_progress(), which owns the merge rules.


-- ─── Helpers ─────────────────────────────────────────────────────────────────

-- True when Postgres knows the time zone. Backs a CHECK on profiles.timezone
-- so story_quota() can trust the column. "immutable" is a white lie (tzdata
-- changes between releases) and a harmless one: zones are added or turned
-- into aliases, not removed.
create function public.is_valid_timezone(tz text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  perform now() at time zone tz;
  return true;
exception
  when invalid_parameter_value then
    return false;
end;
$$;

-- One counter for every pulled table. Within one user's rows, rev order is
-- commit order, because push_progress() holds a per-user lock until commit:
-- a later push for the same user always draws larger numbers. That is what
-- makes "rev > cursor" safe to pull by.
create sequence public.progress_rev_seq as bigint;

create function public.assign_rev()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.rev := old.rev;
    if new is not distinct from old then
      -- Nothing changed (a re-push of known data): skip the write, so other
      -- devices have no reason to pull the row again.
      return null;
    end if;
  end if;
  new.rev := nextval('public.progress_rev_seq');
  return new;
end;
$$;


-- ─── Profiles ────────────────────────────────────────────────────────────────

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  cefr_level    text not null default 'A2'
                check (cefr_level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  daily_goal    int not null default 10 check (daily_goal between 1 and 100),
  goals         text[] not null default '{}' check (cardinality(goals) <= 10),
  reminder_time text check (reminder_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  -- The streak and the story quota roll over at the learner's local midnight.
  timezone      text not null default 'Europe/Istanbul'
                check (public.is_valid_timezone(timezone)),
  -- Client epoch ms of the last settings change; the newest edit wins.
  updated_at    bigint not null default 0,
  created_at    timestamptz not null default now()
);

-- Settings edited on two devices: an older edit that arrives late is dropped.
create function public.profiles_keep_newest()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.updated_at < old.updated_at then
    return null;
  end if;
  return new;
end;
$$;

create trigger profiles_keep_newest
  before update on public.profiles
  for each row execute function public.profiles_keep_newest();


-- ─── Progress ────────────────────────────────────────────────────────────────

create table public.user_words (
  user_id       uuid not null references auth.users (id) on delete cascade,
  word_id       text not null check (char_length(word_id) between 1 and 64),
  status        text not null default 'new'
                check (status in ('new', 'learning', 'review', 'learned', 'suspended')),
  is_saved      boolean not null default false,
  -- Epoch ms of the last save OR unsave; null = never touched. is_saved
  -- merges on this column alone, independently of the schedule, so a save
  -- is never lost to a newer review from a device that never saw it.
  saved_at      bigint,
  box           smallint not null default 0 check (box between 0 and 7),
  ease          real not null default 2.5 check (ease > 0),
  interval_days real not null default 0 check (interval_days >= 0),
  due_at        bigint,
  reps          int not null default 0 check (reps >= 0),
  lapses        int not null default 0 check (lapses >= 0),
  last_grade    smallint check (last_grade between 0 and 3),
  first_seen_at bigint,
  last_seen_at  bigint,
  -- Epoch ms of the last scheduling change: last-write-wins for the schedule.
  updated_at    bigint not null,
  rev           bigint not null,
  primary key (user_id, word_id)
);

create index user_words_pull on public.user_words (user_id, rev);

create trigger user_words_rev
  before insert or update on public.user_words
  for each row execute function public.assign_rev();

-- Append-only. Never updated, never deleted except with the account.
create table public.review_events (
  id              uuid primary key, -- generated on the device: re-pushes are idempotent
  user_id         uuid not null references auth.users (id) on delete cascade,
  word_id         text not null check (char_length(word_id) between 1 and 64),
  grade           smallint not null check (grade between 0 and 3),
  source          text not null check (source in ('deck', 'review', 'story_tap', 'placement')),
  elapsed_ms      int check (elapsed_ms >= 0),
  interval_before real,
  interval_after  real,
  was_new         boolean not null default false,
  reviewed_at     bigint not null,
  day             date not null, -- the learner's local day
  rev             bigint not null
);

create index review_events_pull on public.review_events (user_id, rev);
-- Corpus-wide difficulty analysis ("which words does everyone miss?").
create index review_events_word on public.review_events (word_id);

create trigger review_events_rev
  before insert or update on public.review_events
  for each row execute function public.assign_rev();

create table public.daily_stats (
  user_id        uuid not null references auth.users (id) on delete cascade,
  day            date not null, -- the learner's local day
  cards          int not null default 0 check (cards >= 0),
  new_learned    int not null default 0 check (new_learned >= 0),
  reviewed       int not null default 0 check (reviewed >= 0),
  correct        int not null default 0 check (correct >= 0),
  goal           int not null default 10 check (goal between 1 and 100),
  goal_met       boolean not null default false,
  seconds_active int not null default 0 check (seconds_active >= 0),
  updated_at     bigint not null,
  rev            bigint not null,
  primary key (user_id, day)
);

create index daily_stats_pull on public.daily_stats (user_id, rev);

create trigger daily_stats_rev
  before insert or update on public.daily_stats
  for each row execute function public.assign_rev();

create table public.word_reports (
  id         uuid primary key, -- generated on the device
  user_id    uuid not null references auth.users (id) on delete cascade,
  word_id    text not null check (char_length(word_id) between 1 and 64),
  reason     text not null check (char_length(reason) between 1 and 60),
  note       text check (char_length(note) <= 1000),
  created_at bigint not null
);

create index word_reports_word on public.word_reports (word_id);


-- ─── AI ──────────────────────────────────────────────────────────────────────

-- Written only by the generate-story Edge Function (service role).
create table public.stories (
  id            uuid primary key default gen_random_uuid(),
  -- Kept when the author deletes their account: the cache serves everyone.
  user_id       uuid references auth.users (id) on delete set null,
  -- sha256 of the canonical request; the second identical request is free.
  cache_key     text not null unique,
  level         text not null check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  length        text not null check (length in ('short', 'medium', 'long')),
  genre         text,
  word_ids      text[] not null,
  title         text not null,
  title_tr      text not null,
  paragraphs    jsonb not null, -- [{ "en": "…**word**…", "tr": "…" }]
  model         text,           -- the model that actually answered (fallbacks included)
  input_tokens  int,
  output_tokens int,
  created_at    timestamptz not null default now()
);

create index stories_user on public.stories (user_id, created_at desc);

create table public.ai_usage (
  id            bigserial primary key,
  user_id       uuid not null references auth.users (id) on delete cascade,
  kind          text not null check (kind in ('story', 'explain', 'examples')),
  cache_hit     boolean not null default false,
  input_tokens  int,
  output_tokens int,
  cost_usd      numeric(10, 6),
  created_at    timestamptz not null default now()
);

-- "How many stories today": the quota check.
create index ai_usage_user_time on public.ai_usage (user_id, created_at desc);


-- ─── Row level security ──────────────────────────────────────────────────────
--
-- Supabase's default privileges hand every new table to anon and
-- authenticated; RLS is what actually guards the rows. Privileges are also
-- narrowed here, so a missing policy can't turn into an open table:
-- clients get SELECT on their own rows and nothing else. Writes go through
-- push_progress(). stories has no policy at all: no client role sees it.

alter table public.profiles      enable row level security;
alter table public.user_words    enable row level security;
alter table public.review_events enable row level security;
alter table public.daily_stats   enable row level security;
alter table public.word_reports  enable row level security;
alter table public.stories       enable row level security;
alter table public.ai_usage      enable row level security;

revoke all on public.profiles, public.user_words, public.review_events, public.daily_stats,
  public.word_reports, public.stories, public.ai_usage
  from anon, authenticated;
revoke all on sequence public.progress_rev_seq, public.ai_usage_id_seq from anon, authenticated;

-- (select auth.uid()) rather than auth.uid(): evaluated once per statement, not per row.
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: create own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
grant select, insert, update on public.profiles to authenticated;

create policy "user_words: read own" on public.user_words
  for select to authenticated using (user_id = (select auth.uid()));
create policy "review_events: read own" on public.review_events
  for select to authenticated using (user_id = (select auth.uid()));
create policy "daily_stats: read own" on public.daily_stats
  for select to authenticated using (user_id = (select auth.uid()));
create policy "word_reports: read own" on public.word_reports
  for select to authenticated using (user_id = (select auth.uid()));
create policy "ai_usage: read own" on public.ai_usage
  for select to authenticated using (user_id = (select auth.uid()));
grant select on public.user_words, public.review_events, public.daily_stats,
  public.word_reports, public.ai_usage
  to authenticated;


-- ─── RPC: push_progress ──────────────────────────────────────────────────────
--
-- The only write path for progress. SECURITY DEFINER rather than invoker:
-- the merge rules and the per-user ordering of rev must hold for every
-- write, so clients get no INSERT/UPDATE privilege that could go around
-- them. In exchange the function never trusts the input for identity:
-- user_id always comes from auth.uid(), and search_path is empty so every
-- name below is schema-qualified.
--
-- Merge rules (any order, any number of repeats gives the same result):
--   user_words     schedule: last-write-wins on updated_at
--                  is_saved + saved_at: last-write-wins on saved_at
--                  first_seen_at: the earliest known
--   review_events  insert once per id
--   daily_stats    counters: the larger value; goal_met: either; goal: newest
--   word_reports   insert once per id
create function public.push_progress(
  p_words   jsonb default '[]'::jsonb,
  p_events  jsonb default '[]'::jsonb,
  p_days    jsonb default '[]'::jsonb,
  p_reports jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid constant uuid := auth.uid();
  max_rows constant int := 2000;
begin
  if uid is null then
    raise exception 'push_progress: not signed in' using errcode = '42501';
  end if;

  p_words := coalesce(p_words, '[]'::jsonb);
  p_events := coalesce(p_events, '[]'::jsonb);
  p_days := coalesce(p_days, '[]'::jsonb);
  p_reports := coalesce(p_reports, '[]'::jsonb);

  if jsonb_typeof(p_words) <> 'array' or jsonb_typeof(p_events) <> 'array'
     or jsonb_typeof(p_days) <> 'array' or jsonb_typeof(p_reports) <> 'array' then
    raise exception 'push_progress: every argument must be a JSON array' using errcode = '22023';
  end if;

  if greatest(jsonb_array_length(p_words), jsonb_array_length(p_events),
              jsonb_array_length(p_days), jsonb_array_length(p_reports)) > max_rows then
    raise exception 'push_progress: at most % rows per array; send the rest in another call', max_rows
      using errcode = '54000';
  end if;

  -- One push at a time per user, held until commit (see progress_rev_seq).
  perform pg_advisory_xact_lock(hashtextextended('lexio.push_progress:' || uid::text, 0));

  -- A word sent twice in one batch keeps its newest copy: ON CONFLICT can
  -- touch a row only once per statement.
  insert into public.user_words as cur (
    user_id, word_id, status, is_saved, saved_at, box, ease, interval_days, due_at,
    reps, lapses, last_grade, first_seen_at, last_seen_at, updated_at
  )
  select distinct on (w.word_id)
    uid, w.word_id, coalesce(w.status, 'new'), coalesce(w.is_saved, false), w.saved_at,
    coalesce(w.box, 0), coalesce(w.ease, 2.5), coalesce(w.interval_days, 0), w.due_at,
    coalesce(w.reps, 0), coalesce(w.lapses, 0), w.last_grade,
    w.first_seen_at, w.last_seen_at, w.updated_at
  from jsonb_to_recordset(p_words) as w (
    word_id text, status text, is_saved boolean, saved_at bigint, box smallint, ease real,
    interval_days real, due_at bigint, reps int, lapses int, last_grade smallint,
    first_seen_at bigint, last_seen_at bigint, updated_at bigint
  )
  order by w.word_id, w.updated_at desc, w.saved_at desc nulls last
  on conflict (user_id, word_id) do update set
    status        = case when excluded.updated_at > cur.updated_at then excluded.status        else cur.status        end,
    box           = case when excluded.updated_at > cur.updated_at then excluded.box           else cur.box           end,
    ease          = case when excluded.updated_at > cur.updated_at then excluded.ease          else cur.ease          end,
    interval_days = case when excluded.updated_at > cur.updated_at then excluded.interval_days else cur.interval_days end,
    due_at        = case when excluded.updated_at > cur.updated_at then excluded.due_at        else cur.due_at        end,
    reps          = case when excluded.updated_at > cur.updated_at then excluded.reps          else cur.reps          end,
    lapses        = case when excluded.updated_at > cur.updated_at then excluded.lapses        else cur.lapses        end,
    last_grade    = case when excluded.updated_at > cur.updated_at then excluded.last_grade    else cur.last_grade    end,
    last_seen_at  = case when excluded.updated_at > cur.updated_at then excluded.last_seen_at  else cur.last_seen_at  end,
    updated_at    = greatest(cur.updated_at, excluded.updated_at),
    -- least() skips nulls: a device that never showed the word doesn't erase the date.
    first_seen_at = least(cur.first_seen_at, excluded.first_seen_at),
    is_saved      = case when coalesce(excluded.saved_at, -1) > coalesce(cur.saved_at, -1)
                         then excluded.is_saved else cur.is_saved end,
    saved_at      = case when coalesce(excluded.saved_at, -1) > coalesce(cur.saved_at, -1)
                         then excluded.saved_at else cur.saved_at end;

  insert into public.review_events (
    id, user_id, word_id, grade, source, elapsed_ms, interval_before, interval_after,
    was_new, reviewed_at, day
  )
  select
    e.id, uid, e.word_id, e.grade, e.source,
    -- A card left open for days must not block the whole sync on an int overflow.
    least(greatest(e.elapsed_ms, 0), 2147483647)::int,
    e.interval_before, e.interval_after, coalesce(e.was_new, false), e.reviewed_at, e.day
  from jsonb_to_recordset(p_events) as e (
    id uuid, word_id text, grade smallint, source text, elapsed_ms bigint,
    interval_before real, interval_after real, was_new boolean, reviewed_at bigint, day date
  )
  on conflict (id) do nothing;

  insert into public.daily_stats as cur (
    user_id, day, cards, new_learned, reviewed, correct, goal, goal_met, seconds_active, updated_at
  )
  select distinct on (d.day)
    uid, d.day, coalesce(d.cards, 0), coalesce(d.new_learned, 0), coalesce(d.reviewed, 0),
    coalesce(d.correct, 0), coalesce(d.goal, 10), coalesce(d.goal_met, false),
    coalesce(d.seconds_active, 0), d.updated_at
  from jsonb_to_recordset(p_days) as d (
    day date, cards int, new_learned int, reviewed int, correct int, goal int,
    goal_met boolean, seconds_active int, updated_at bigint
  )
  order by d.day, d.updated_at desc
  on conflict (user_id, day) do update set
    -- Two devices on the same day each count their own cards; the larger
    -- count is the closer one, and re-pushing can't inflate it.
    cards          = greatest(cur.cards, excluded.cards),
    new_learned    = greatest(cur.new_learned, excluded.new_learned),
    reviewed       = greatest(cur.reviewed, excluded.reviewed),
    correct        = greatest(cur.correct, excluded.correct),
    seconds_active = greatest(cur.seconds_active, excluded.seconds_active),
    goal_met       = cur.goal_met or excluded.goal_met,
    goal           = case when excluded.updated_at > cur.updated_at then excluded.goal else cur.goal end,
    updated_at     = greatest(cur.updated_at, excluded.updated_at);

  insert into public.word_reports (id, user_id, word_id, reason, note, created_at)
  select r.id, uid, r.word_id, r.reason, r.note, r.created_at
  from jsonb_to_recordset(p_reports) as r (
    id uuid, word_id text, reason text, note text, created_at bigint
  )
  on conflict (id) do nothing;

  return jsonb_build_object(
    'words', jsonb_array_length(p_words),
    'events', jsonb_array_length(p_events),
    'days', jsonb_array_length(p_days),
    'reports', jsonb_array_length(p_reports)
  );
end;
$$;


-- ─── RPC: story_quota ────────────────────────────────────────────────────────
--
-- Free tier: three generated stories per local day. Cache hits are free and
-- don't count. The generate-story Edge Function calls this with the user's
-- own token, so the app and the server always agree on the number.
create function public.story_quota()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  uid constant uuid := auth.uid();
  story_limit constant int := 3;
  tz text;
  local_today timestamp;
  day_start timestamptz;
  day_end timestamptz;
  used int;
begin
  if uid is null then
    raise exception 'story_quota: not signed in' using errcode = '42501';
  end if;

  select p.timezone into tz from public.profiles p where p.id = uid;
  tz := coalesce(tz, 'Europe/Istanbul');

  local_today := date_trunc('day', now() at time zone tz);
  day_start := local_today at time zone tz;
  -- Computed in local time, so a 23- or 25-hour DST day still ends at midnight.
  day_end := (local_today + interval '1 day') at time zone tz;

  select count(*) into used
  from public.ai_usage a
  where a.user_id = uid
    and a.kind = 'story'
    and not a.cache_hit
    and a.created_at >= day_start;

  return jsonb_build_object(
    'limit', story_limit,
    'used', used,
    'remaining', greatest(story_limit - used, 0),
    'resets_at', (extract(epoch from day_end) * 1000)::bigint
  );
end;
$$;


-- ─── RPC: delete_account ─────────────────────────────────────────────────────
--
-- Required by both app stores. Deleting the auth user cascades through every
-- table above; stories survive with user_id = null, since the cache is shared.
create function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid constant uuid := auth.uid();
begin
  if uid is null then
    raise exception 'delete_account: not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;
end;
$$;


-- ─── Function privileges ─────────────────────────────────────────────────────

revoke all on function public.push_progress(jsonb, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.story_quota() from public, anon;
revoke all on function public.delete_account() from public, anon;

grant execute on function public.push_progress(jsonb, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.story_quota() to authenticated;
grant execute on function public.delete_account() to authenticated;

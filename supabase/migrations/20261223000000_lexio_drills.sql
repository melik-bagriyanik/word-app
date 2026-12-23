-- Lexio — drills.
--
-- A word answered "Bilmiyorum" is no longer due again ten minutes later: it
-- is asked on days 1, 2, 4, 7 and 10 after the answer, and a word answered
-- "Zor" on days 1, 3 and 5, before either goes back to the interval ladder.
-- user_words keeps which drill a word is in and which of its days it is
-- waiting for, mirroring the app's local migration 2 (src/db/migrations.ts).
--
-- push_progress() is replaced to carry the two columns. They merge with the
-- rest of the schedule, last-write-wins on updated_at, so a push from an app
-- that predates drills (no drill fields) clears a drill only when its
-- schedule is the newer one. Replacing the function keeps its owner and the
-- grants from the first migration.

alter table public.user_words
  add column drill      text check (drill in ('unknown', 'hard')),
  add column drill_step smallint not null default 0 check (drill_step between 0 and 9);

create or replace function public.push_progress(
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
    reps, lapses, last_grade, first_seen_at, last_seen_at, updated_at, drill, drill_step
  )
  select distinct on (w.word_id)
    uid, w.word_id, coalesce(w.status, 'new'), coalesce(w.is_saved, false), w.saved_at,
    coalesce(w.box, 0), coalesce(w.ease, 2.5), coalesce(w.interval_days, 0), w.due_at,
    coalesce(w.reps, 0), coalesce(w.lapses, 0), w.last_grade,
    w.first_seen_at, w.last_seen_at, w.updated_at, w.drill, coalesce(w.drill_step, 0)
  from jsonb_to_recordset(p_words) as w (
    word_id text, status text, is_saved boolean, saved_at bigint, box smallint, ease real,
    interval_days real, due_at bigint, reps int, lapses int, last_grade smallint,
    first_seen_at bigint, last_seen_at bigint, updated_at bigint, drill text, drill_step smallint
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
    drill         = case when excluded.updated_at > cur.updated_at then excluded.drill         else cur.drill         end,
    drill_step    = case when excluded.updated_at > cur.updated_at then excluded.drill_step    else cur.drill_step    end,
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

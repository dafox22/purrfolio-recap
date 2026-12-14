-- Fixes after the security check (14 Dec 2026). Run in the Supabase SQL editor BEFORE the code
-- that uses it is pushed: the code then calls recap_admit_job, seal_take and seal_put. The old
-- functions stay, so the code that runs now keeps working until the push.
-- Safe to run more than once. Undo: at the end of this file.
--
-- What changes:
-- - A new recap is admitted and stored in one step, under the owner's lock: requests of one
--   wallet at the same moment can no longer start more than five recaps a day between them.
-- - A recap whose wallets were all read before (every one kept in the cache) is not held by the
--   day's or the month's stop: it costs almost no calls. The code also asks for lower stops for
--   a wallet without a Seeker Genesis Token (60 %): no change here, they are arguments.
-- - A wallet has at most one live seal transaction: seal_tries keeps the one handed out last
--   until it landed, failed or expired, and the place is held while one is built.

-- Answers ok, wait, busy, daily or wallets like recap_admit (six arguments), and when the answer
-- is ok or wait it stores `job` (a row of public.jobs as JSON) in the same step: waiting, with
-- its run day, for wait. `kept_keys`: the cache keys of the recap's wallets; when every one of
-- them is kept, the stops for calls do not hold the recap.
create or replace function public.recap_admit_job(job jsonb, marks text[], kept_keys text[], max_marks int, max_day_jobs int, max_day_calls int, max_month_calls int)
returns text
language plpgsql
as $$
declare
  who text := job ->> 'owner';
  kept boolean := false;
  calls_month bigint;
  calls_today bigint;
  run_on date := current_date;
  jobs_that_day int;
  marks_before int;
  marks_after int;
begin
  if who is null or job ->> 'id' is null then
    raise exception 'recap_admit_job: the job has no id or owner';
  end if;
  -- One request of an owner at a time (the same lock as recap_admit), so two at once cannot both
  -- take the last place: the job is in the table before the lock is let go.
  perform pg_advisory_xact_lock(hashtext('recap_admit:' || who));
  if coalesce(cardinality(kept_keys), 0) > 0 then
    select count(distinct c.key) = (select count(distinct k) from unnest(kept_keys) as k)
      into kept
      from public.cache c
      where c.key = any (kept_keys) and c.expires_at > now();
  end if;
  if not kept then
    select coalesce(sum(u.calls), 0) into calls_month from public.usage u where u.day >= date_trunc('month', current_date);
    if calls_month >= max_month_calls then
      return 'busy';
    end if;
    select coalesce(sum(u.calls), 0) into calls_today from public.usage u where u.day = current_date;
    if calls_today >= max_day_calls then
      run_on := current_date + 1;
    end if;
  end if;
  -- A recap counts for the day it runs on. A job that failed after only a few calls (Coingecko
  -- was down) does not take a place.
  select count(*) into jobs_that_day
    from public.jobs j
    where j.owner = who and coalesce(j.run_day, j.created_at::date) = run_on and (j.status <> 'failed' or j.calls >= 200);
  if jobs_that_day >= max_day_jobs then
    return 'daily';
  end if;
  select count(*) into marks_before from public.owner_marks m where m.owner = who;
  select count(*) into marks_after from (
    select m.mark from public.owner_marks m where m.owner = who
    union
    select x.mark from unnest(marks) as x(mark)
  ) every_mark;
  -- Only a new mark past the number is refused: the wallets added before keep working.
  if marks_after > max_marks and marks_after > marks_before then
    return 'wallets';
  end if;
  insert into public.owner_marks (owner, mark)
    select who, x.mark from unnest(marks) as x(mark)
    on conflict do nothing;
  if run_on > current_date then
    job := job || jsonb_build_object('status', 'waiting', 'run_day', run_on);
  end if;
  insert into public.jobs select (jsonb_populate_record(null::public.jobs, job)).*;
  if run_on > current_date then
    return 'wait';
  end if;
  return 'ok';
end;
$$;

revoke execute on function public.recap_admit_job(jsonb, text[], text[], int, int, int, int) from public, anon, authenticated;
grant execute on function public.recap_admit_job(jsonb, text[], text[], int, int, int, int) to service_role;

-- The seal transaction a wallet was handed last, while its end is not known: signature,
-- blockhash, lastValidBlockHeight, goal and the time the blockhash was asked for. Removed with
-- the row by daily_cleanup, like the tries.
alter table public.seal_tries add column if not exists live jsonb;
-- While a transaction of the wallet is being built, no second one is.
alter table public.seal_tries add column if not exists held_until timestamptz;

-- In one step, under the row lock: {"live": ...} when the wallet has a live transaction,
-- {"busy": true} while one is being built, {"limit": true} with no tries left, else one more try
-- is counted, the place is held for `hold_seconds` and the answer is {"ok": true}.
create or replace function public.seal_take(who text, tries int, hold_seconds double precision)
returns jsonb
language plpgsql
as $$
declare
  mine public.seal_tries%rowtype;
begin
  insert into public.seal_tries (wallet, used) values (who, 0) on conflict do nothing;
  select * into mine from public.seal_tries s where s.wallet = who for update;
  if mine.live is not null then
    return jsonb_build_object('live', mine.live);
  end if;
  if mine.held_until is not null and mine.held_until > now() then
    return jsonb_build_object('busy', true);
  end if;
  if mine.used >= tries then
    return jsonb_build_object('limit', true);
  end if;
  update public.seal_tries s
    set used = s.used + 1, held_until = now() + make_interval(secs => hold_seconds), updated_at = now()
    where s.wallet = who;
  return jsonb_build_object('ok', true);
end;
$$;

-- Sets the live transaction (null: none) and frees the place. give_back: the try is given back,
-- no transaction was built for it.
create or replace function public.seal_put(who text, new_live jsonb, give_back boolean)
returns void
language sql
as $$
  update public.seal_tries s
    set live = nullif(new_live, 'null'::jsonb),
        held_until = null,
        used = case when give_back then greatest(0, s.used - 1) else s.used end,
        updated_at = now()
    where s.wallet = who;
$$;

revoke execute on function public.seal_take(text, int, double precision) from public, anon, authenticated;
revoke execute on function public.seal_put(text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.seal_take(text, int, double precision) to service_role;
grant execute on function public.seal_put(text, jsonb, boolean) to service_role;

-- Undo (after the code that uses it is rolled back):
--   drop function if exists public.recap_admit_job(jsonb, text[], text[], int, int, int, int);
--   drop function if exists public.seal_take(text, int, double precision);
--   drop function if exists public.seal_put(text, jsonb, boolean);
--   The columns live and held_until of seal_tries can stay.

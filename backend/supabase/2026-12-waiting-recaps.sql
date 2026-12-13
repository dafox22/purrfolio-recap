-- Waiting recaps (Foxy, 13 Dec 2026). Run in the Supabase SQL editor BEFORE the code that uses it
-- is pushed: the code then calls recap_admit with six arguments and job_unwait. The old
-- five-argument recap_admit stays, so the code that runs now keeps working until the push.
-- Safe to run more than once. Undo: at the end of this file.
--
-- What changes:
-- - The day's stop (now 125,000 calls) no longer refuses: a recap asked for past it waits for
--   00:00 UTC (status 'waiting', run_day = the next day) and starts then, first asked first.
-- - A recap counts for its owner's day it runs on: five a day per wallet, waiting ones included.
-- - The month has a stop (470,000 calls): past it no new recap starts. Its answer is 'busy'.
-- - daily_cleanup keeps a waiting recap (for up to 40 days, if the month's stop holds it).

alter table public.jobs add column if not exists run_day date;

-- The place of a waiting recap among the waiting ones, and the first waiting one.
create index if not exists jobs_waiting on public.jobs (created_at, id) where status = 'waiting';
-- Recaps that waited and stopped half way, carried on by the server alone.
create index if not exists jobs_waited on public.jobs (created_at) where run_day is not null and status in ('queued', 'running');

-- Answers ok (start now), wait (the day's calls are used up: wait for the next UTC day), busy (the
-- month's calls are used up), daily (this owner's recaps of that day are used up) or wallets.
create or replace function public.recap_admit(who text, marks text[], max_marks int, max_day_jobs int, max_day_calls int, max_month_calls int)
returns text
language plpgsql
as $$
declare
  calls_month bigint;
  calls_today bigint;
  run_on date := current_date;
  jobs_that_day int;
  marks_after int;
begin
  -- One request of an owner at a time, so two at once cannot both take the last place.
  perform pg_advisory_xact_lock(hashtext('recap_admit:' || who));
  select coalesce(sum(u.calls), 0) into calls_month from public.usage u where u.day >= date_trunc('month', current_date);
  if calls_month >= max_month_calls then
    return 'busy';
  end if;
  select coalesce(sum(u.calls), 0) into calls_today from public.usage u where u.day = current_date;
  if calls_today >= max_day_calls then
    run_on := current_date + 1;
  end if;
  -- A recap counts for the day it runs on. A job that failed after only a few calls (Coingecko
  -- was down) does not take a place.
  select count(*) into jobs_that_day
    from public.jobs j
    where j.owner = who and coalesce(j.run_day, j.created_at::date) = run_on and (j.status <> 'failed' or j.calls >= 200);
  if jobs_that_day >= max_day_jobs then
    return 'daily';
  end if;
  select count(*) into marks_after from (
    select m.mark from public.owner_marks m where m.owner = who
    union
    select x.mark from unnest(marks) as x(mark)
  ) every_mark;
  if marks_after > max_marks then
    return 'wallets';
  end if;
  insert into public.owner_marks (owner, mark)
    select who, x.mark from unnest(marks) as x(mark)
    on conflict do nothing;
  if run_on > current_date then
    return 'wait';
  end if;
  return 'ok';
end;
$$;

-- Takes the waiting recap that was asked for first, of those whose day has come, and puts it in
-- line. The row lock and skip locked let callers at the same moment take different recaps.
create or replace function public.job_unwait()
returns setof public.jobs
language plpgsql
as $$
begin
  return query
  update public.jobs j
  set status = 'queued', touched_at = 'epoch'
  where j.id = (
    select w.id from public.jobs w
    where w.status = 'waiting' and w.run_day <= current_date
    order by w.created_at, w.id
    limit 1
    for update skip locked
  )
  returning j.*;
end;
$$;

-- As in schema.sql, with one change: a waiting recap is kept (up to 40 days old).
create or replace function public.daily_cleanup()
returns table (recaps bigint, bot_hits bigint, calls bigint, ms bigint)
language plpgsql
as $$
declare
  recaps_kept_until constant timestamptz := timestamptz '2027-01-01 00:00:00+00';
begin
  delete from public.cache c where c.expires_at < now();
  delete from public.jobs j
  where j.created_at < now() - interval '2 days'
    and (j.status <> 'waiting' or j.created_at < now() - interval '40 days')
    and (
      now() >= recaps_kept_until
      or (j.status <> 'ready' and j.story is null)
      or exists (
        select 1 from public.jobs n
        where n.owner = j.owner and n.key = j.key and n.status = 'ready' and n.created_at > j.created_at
      )
    );
  delete from public.rate r where r.minute < floor(extract(epoch from now()) / 60) - 60;
  -- The marks of added wallets (table owner_marks) go with the recaps: kept to the end of the
  -- recap year, after that for 2 days.
  delete from public.owner_marks m where now() >= recaps_kept_until and m.created_at < now() - interval '2 days';
  -- The note of a sealed goal (table promises, further down) is kept to the end of the year
  -- after its recap year: a goal of the 2026 recap goes from 1 January 2028. The wallet's
  -- counter of tries goes with it, unless the wallet has a newer promise that still stands. A
  -- counter of a wallet that never sealed goes by the same day, counted from its last try (a
  -- try before April belongs to the recap of the year before). The Recap privacy page names
  -- the day: change both together.
  with gone as (
    delete from public.promises p
    where now() >= make_timestamptz(p.year + 2, 1, 1, 0, 0, 0, 'UTC')
    returning p.wallet
  )
  delete from public.seal_tries s
  where (
      s.wallet in (select g.wallet from gone g)
      or now() >= make_timestamptz(extract(year from (s.updated_at at time zone 'UTC') - interval '3 months')::int + 2, 1, 1, 0, 0, 0, 'UTC')
    )
    and not exists (
      select 1 from public.promises p
      where p.wallet = s.wallet and now() < make_timestamptz(p.year + 2, 1, 1, 0, 0, 0, 'UTC')
    );
  return query select * from public.usage_add(0, 0, 0, 0);
end;
$$;

revoke execute on function public.recap_admit(text, text[], int, int, int, int) from public, anon, authenticated;
grant execute on function public.recap_admit(text, text[], int, int, int, int) to service_role;
revoke execute on function public.job_unwait() from public, anon, authenticated;
grant execute on function public.job_unwait() to service_role;

-- Undo (after the code that uses it is rolled back):
--   drop function if exists public.job_unwait();
--   drop function if exists public.recap_admit(text, text[], int, int, int, int);
--   drop index if exists public.jobs_waiting;
--   drop index if exists public.jobs_waited;
--   and run daily_cleanup from the previous schema.sql again. The column run_day can stay.

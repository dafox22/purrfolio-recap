-- Added wallets and the Seeker Genesis Token (Foxy, 13 Dec 2026). Run in the Supabase SQL editor
-- BEFORE the code that uses it is pushed, and AFTER 2026-12-waiting-recaps.sql. Safe to run more
-- than once. The server now asks recap_admit for 10 added wallets when the signed in wallet holds
-- a Seeker Genesis Token and for 1 when it does not. One change here: only a request that brings a
-- new wallet past that number is refused; the wallets an owner added before keep working.
-- Undo: run recap_admit from 2026-12-waiting-recaps.sql again.

create or replace function public.recap_admit(who text, marks text[], max_marks int, max_day_jobs int, max_day_calls int, max_month_calls int)
returns text
language plpgsql
as $$
declare
  calls_month bigint;
  calls_today bigint;
  run_on date := current_date;
  jobs_that_day int;
  marks_before int;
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
  select count(*) into marks_before from public.owner_marks m where m.owner = who;
  select count(*) into marks_after from (
    select m.mark from public.owner_marks m where m.owner = who
    union
    select x.mark from unnest(marks) as x(mark)
  ) every_mark;
  -- Only a new mark past the number is refused: the wallets added before keep working (a wallet
  -- without a Seeker Genesis Token may add one, but one that added three before 13 Dec keeps them).
  if marks_after > max_marks and marks_after > marks_before then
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

-- Purrfolio Recap: the tables and functions the backend uses in Supabase.
-- Run the whole file once in the Supabase SQL editor. It can be run again safely.
-- Only the backend reads and writes here, with the project's secret key. Row level security is on
-- and there are no policies, so the public (anon) key can do nothing.

-- The shared cache: token facts, category lists, the $SOL line, sign in nonces.
create table if not exists public.cache (
  key text primary key,
  value jsonb not null,
  expires_at timestamptz not null
);
create index if not exists cache_expires_at on public.cache (expires_at);

-- One row per recap job. The phone polls it.
create table if not exists public.jobs (
  id text primary key,
  owner text not null,
  key text not null,
  wallets jsonb not null,
  time_zone text not null,
  status text not null,
  created_at timestamptz not null default now(),
  touched_at timestamptz not null default 'epoch',
  claims int not null default 0,
  done int not null default 0,
  calls int not null default 0,
  rows int not null default 0,
  summary jsonb,
  bot_wallet text,
  story jsonb
);
-- Added after the first version of the table.
alter table public.jobs add column if not exists story jsonb;
-- A recap that had to wait (status 'waiting'): the UTC day it runs on (13 Dec, see recap_admit).
alter table public.jobs add column if not exists run_day date;
create index if not exists jobs_owner_key on public.jobs (owner, key, created_at desc);
-- The place in line counts unfinished jobs only (supabase/2026-12-ahead-index.sql).
create index if not exists jobs_in_line on public.jobs (created_at) include (touched_at)
  where status in ('queued', 'running');
-- The place of a waiting recap among the waiting ones, and the first waiting one.
create index if not exists jobs_waiting on public.jobs (created_at, id) where status = 'waiting';
-- Recaps that waited and stopped half way, carried on by the server alone.
create index if not exists jobs_waited on public.jobs (created_at) where run_day is not null and status in ('queued', 'running');

-- The finished wallets of a job that is still running.
create table if not exists public.job_parts (
  job_id text not null references public.jobs (id) on delete cascade,
  index int not null,
  rows int not null,
  decisions jsonb not null,
  primary key (job_id, index)
);

-- Coingecko calls reserved per minute, by all function instances together.
create table if not exists public.rate (
  minute bigint primary key,
  used int not null
);

-- Usage per day, to see how close we are to the hosting limits.
create table if not exists public.usage (
  day date primary key,
  recaps int not null default 0,
  bot_hits int not null default 0,
  calls int not null default 0,
  ms bigint not null default 0
);

alter table public.cache enable row level security;
alter table public.jobs enable row level security;
alter table public.job_parts enable row level security;
alter table public.rate enable row level security;
alter table public.usage enable row level security;

create or replace function public.cache_get(keys text[])
returns table (key text, value jsonb)
language sql
as $$
  select c.key, c.value from public.cache c where c.key = any (keys) and c.expires_at > now();
$$;

-- entries: [[key, value], ...]
create or replace function public.cache_set(entries jsonb, keep_seconds double precision)
returns void
language sql
as $$
  insert into public.cache (key, value, expires_at)
  select e ->> 0, e -> 1, now() + make_interval(secs => keep_seconds)
  from jsonb_array_elements(entries) e
  on conflict (key) do update set value = excluded.value, expires_at = excluded.expires_at;
$$;

-- Reads a value and removes it in one step: only one caller ever gets it.
create or replace function public.cache_take(wanted text)
returns jsonb
language sql
as $$
  delete from public.cache c where c.key = wanted and c.expires_at > now() returning c.value;
$$;

-- Puts a mark under `wanted` unless one is kept there already, in one step. True for the one
-- caller that put it, null for every other.
create or replace function public.cache_claim(wanted text, keep_seconds double precision)
returns boolean
language sql
as $$
  insert into public.cache as c (key, value, expires_at)
  values (wanted, 'true'::jsonb, now() + make_interval(secs => keep_seconds))
  on conflict (key) do update set value = excluded.value, expires_at = excluded.expires_at
    where c.expires_at <= now()
  returning true;
$$;

-- Asks for up to `wanted` Coingecko calls in the current minute. Returns how many were granted.
create or replace function public.rate_reserve(max_per_minute int, wanted int)
returns int
language plpgsql
as $$
declare
  this_minute bigint := floor(extract(epoch from now()) / 60);
  used_before int;
  granted int;
begin
  insert into public.rate (minute, used) values (this_minute, 0) on conflict (minute) do nothing;
  select r.used into used_before from public.rate r where r.minute = this_minute for update;
  granted := greatest(0, least(wanted, max_per_minute - used_before));
  if granted > 0 then
    update public.rate set used = used + granted where minute = this_minute;
  end if;
  return granted;
end;
$$;

-- Takes a queued or running job that nobody touched for `stale_seconds`. Only one caller gets it.
create or replace function public.job_claim(job_id text, stale_seconds double precision)
returns setof public.jobs
language sql
as $$
  update public.jobs j
  set status = 'running', touched_at = now(), claims = j.claims + 1
  where j.id = job_id
    and j.status in ('queued', 'running')
    and j.touched_at <= now() - make_interval(secs => stale_seconds)
  returning j.*;
$$;

-- The stops for Coingecko credits (src/recap-jobs.ts holds the numbers). Asked before a new
-- recap job is made. Answers ok, or why not: busy (the day's calls are used up),
-- daily (this owner started its recaps of the day), wallets (this owner added more different
-- wallets than one owner may). On ok the marks are remembered.
-- A mark stands for one added wallet of one owner. It is a keyed hash made by the server, not
-- an address: the table shows how many different wallets an owner added, never which.
create table if not exists public.owner_marks (
  owner text not null,
  mark text not null,
  created_at timestamptz not null default now(),
  primary key (owner, mark)
);
alter table public.owner_marks enable row level security;

create or replace function public.recap_admit(who text, marks text[], max_marks int, max_day_jobs int, max_day_calls int)
returns text
language plpgsql
as $$
declare
  calls_today bigint;
  jobs_today int;
  marks_after int;
begin
  -- One request of an owner at a time, so two at once cannot both take the last place.
  perform pg_advisory_xact_lock(hashtext('recap_admit:' || who));
  select coalesce(sum(u.calls), 0) into calls_today from public.usage u where u.day = current_date;
  if calls_today >= max_day_calls then
    return 'busy';
  end if;
  -- A job that failed after only a few calls (Coingecko was down) does not take a place.
  select count(*) into jobs_today
    from public.jobs j
    where j.owner = who and j.created_at >= current_date::timestamptz and (j.status <> 'failed' or j.calls >= 200);
  if jobs_today >= max_day_jobs then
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
  return 'ok';
end;
$$;

grant all on table public.owner_marks to service_role;
revoke all on table public.owner_marks from anon, authenticated;
revoke execute on function public.recap_admit(text, text[], int, int, int) from public, anon, authenticated;
grant execute on function public.recap_admit(text, text[], int, int, int) to service_role;

-- The admission since 13 Dec 2026 (supabase/2026-12-waiting-recaps.sql). The five-argument
-- function above is the one of the code before; it can go once no deployment calls it.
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

revoke execute on function public.recap_admit(text, text[], int, int, int, int) from public, anon, authenticated;
grant execute on function public.recap_admit(text, text[], int, int, int, int) to service_role;
revoke execute on function public.job_unwait() from public, anon, authenticated;
grant execute on function public.job_unwait() to service_role;

-- Adds to today's usage and returns the totals of this month.
create or replace function public.usage_add(add_recaps int, add_bot_hits int, add_calls int, add_ms bigint)
returns table (recaps bigint, bot_hits bigint, calls bigint, ms bigint)
language plpgsql
as $$
begin
  insert into public.usage as u (day, recaps, bot_hits, calls, ms)
  values (current_date, add_recaps, add_bot_hits, add_calls, add_ms)
  on conflict (day) do update
    set recaps = u.recaps + excluded.recaps,
        bot_hits = u.bot_hits + excluded.bot_hits,
        calls = u.calls + excluded.calls,
        ms = u.ms + excluded.ms;
  return query
    select coalesce(sum(t.recaps), 0)::bigint, coalesce(sum(t.bot_hits), 0)::bigint, coalesce(sum(t.calls), 0)::bigint, coalesce(sum(t.ms), 0)::bigint
    from public.usage t
    where t.day >= date_trunc('month', current_date);
end;
$$;

-- The day's Coingecko calls of each signed in wallet (Foxy, 13 Dec): past 1,000 a new recap is
-- refused as 'daily'. Kept three days.
create table if not exists public.owner_calls (
  owner text not null,
  day date not null,
  calls int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (owner, day)
);
alter table public.owner_calls enable row level security;
grant all on table public.owner_calls to service_role;
revoke all on table public.owner_calls from anon, authenticated;

-- Adds calls to this wallet's day (UTC) and returns the day's total. With 0 it only reads.
create or replace function public.owner_calls_add(who text, add_calls int)
returns int
language plpgsql
as $$
declare
  total int;
begin
  if add_calls > 0 then
    insert into public.owner_calls as o (owner, day, calls)
    values (who, current_date, add_calls)
    on conflict (owner, day) do update
      set calls = o.calls + excluded.calls, updated_at = now()
    returning o.calls into total;
  else
    select o.calls into total from public.owner_calls o where o.owner = who and o.day = current_date;
  end if;
  return coalesce(total, 0);
end;
$$;

revoke execute on function public.owner_calls_add(text, int) from public, anon, authenticated;
grant execute on function public.owner_calls_add(text, int) to service_role;

-- Reserves up to `want` calls of this wallet's UTC day, never past `max_calls` for the day, in
-- one step: the row is locked, so recaps of one wallet that start at once cannot all take the
-- same calls. Returns {"day": "YYYY-MM-DD", "granted": n}; granted is 0 when the day is used up.
create or replace function public.owner_calls_reserve(who text, want int, max_calls int)
returns jsonb
language plpgsql
as $$
declare
  have int;
  got int;
begin
  insert into public.owner_calls as o (owner, day, calls)
  values (who, current_date, 0)
  on conflict (owner, day) do nothing;
  select o.calls into have from public.owner_calls o where o.owner = who and o.day = current_date for update;
  got := least(greatest(want, 0), greatest(max_calls - have, 0));
  if got > 0 then
    update public.owner_calls o set calls = o.calls + got, updated_at = now()
    where o.owner = who and o.day = current_date;
  end if;
  return jsonb_build_object('day', to_char(current_date, 'YYYY-MM-DD'), 'granted', got);
end;
$$;

-- Gives back reserved calls of `on_day` that were not used. Never below 0.
create or replace function public.owner_calls_release(who text, on_day date, give_back int)
returns void
language sql
as $$
  update public.owner_calls o set calls = greatest(o.calls - greatest(give_back, 0), 0)
  where o.owner = who and o.day = on_day;
$$;

revoke execute on function public.owner_calls_reserve(text, int, int) from public, anon, authenticated;
revoke execute on function public.owner_calls_release(text, date, int) from public, anon, authenticated;
grant execute on function public.owner_calls_reserve(text, int, int) to service_role;
grant execute on function public.owner_calls_release(text, date, int) to service_role;

-- Numbers for the Telegram alerts (backend/src/alerts.ts). Only counts leave the database.
-- Recaps asked for in the last hour.
create index if not exists jobs_created on public.jobs (created_at);

create or replace function public.alert_counts(owner_max int)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'day_calls', coalesce((select u.calls from public.usage u where u.day = current_date), 0),
    'month_calls', coalesce((select sum(u.calls) from public.usage u where u.day >= date_trunc('month', current_date)), 0),
    -- Signed in wallets past their calls of the day that spent in the last hour.
    'owners_spent', (select count(*) from public.owner_calls o
      where o.day = current_date and o.calls >= owner_max and o.updated_at > now() - interval '1 hour'),
    -- Accounts whose first recap was asked for in the last hour: no older job of theirs is kept.
    'new_owners', (select count(*) from (
        select distinct j.owner from public.jobs j where j.created_at > now() - interval '1 hour'
      ) r
      where not exists (select 1 from public.jobs o where o.owner = r.owner and o.created_at <= now() - interval '1 hour')),
    'created', (select count(*) from public.jobs j where j.created_at > now() - interval '1 hour'),
    'failed', (select count(*) from public.jobs j where j.created_at > now() - interval '1 hour' and j.status = 'failed')
  );
$$;

revoke execute on function public.alert_counts(int) from public, anon, authenticated;
grant execute on function public.alert_counts(int) to service_role;

-- Daily housekeeping: drops what is expired or old, returns the totals of this month.
--
-- Recap jobs (Foxy, 10 Dec): the newest finished recap of a wallet set is kept until the end of
-- the recap year. Everything else goes after 2 days, as before: a job that failed, never
-- finished or had no story (not enough data, bot), and an older copy of a recap that has a newer
-- finished one for the same owner and wallet set. From the day below on, every job goes after
-- 2 days again. The Recap privacy page names the same day: change both together.
-- No job younger than 2 days is ever removed, so a recap somebody is looking at stays.
-- A job that has a story is a finished recap even while it is not ready (13 Dec): a partial
-- story is made again on the same job, which is queued or running meanwhile (recap-jobs.ts,
-- reopen). If its worker died then, the job keeps its story and the next opening carries on.
-- A waiting recap (13 Dec) is kept while it waits, for up to 40 days (the month's stop may hold it).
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
  -- The day's calls of each signed in wallet: today and the two days before.
  delete from public.owner_calls o where o.day < current_date - 2;
  -- The marks of added wallets (table owner_marks) go with the recaps: kept to the end of the
  -- recap year, after that for 2 days.
  delete from public.owner_marks m where now() >= recaps_kept_until and m.created_at < now() - interval '2 days';
  -- The note of a sealed goal (table promises, further down) is kept to the end of the year
  -- after its recap year: a goal of the 2026 recap goes from 1 January 2028. The wallet's
  -- counter of tries goes with it, unless the wallet has a newer promise that still stands. A
  -- counter of a wallet that never sealed goes by the same day, counted from its last try: every
  -- try before 2028 belongs to the 2026 recap, which stays open all through 2027 (2 Jan 2027).
  -- From 2028 on, a try before April belongs to the recap of the year before. The Recap privacy
  -- page names the day: change both together. A 2027 recap needs its own line here.
  with gone as (
    delete from public.promises p
    where now() >= make_timestamptz(p.year + 2, 1, 1, 0, 0, 0, 'UTC')
    returning p.wallet
  )
  delete from public.seal_tries s
  where (
      s.wallet in (select g.wallet from gone g)
      or now() >= case
        when s.updated_at < timestamptz '2028-01-01 00:00:00+00' then timestamptz '2028-01-01 00:00:00+00'
        else make_timestamptz(extract(year from (s.updated_at at time zone 'UTC') - interval '3 months')::int + 2, 1, 1, 0, 0, 0, 'UTC')
      end
    )
    and not exists (
      select 1 from public.promises p
      where p.wallet = s.wallet and now() < make_timestamptz(p.year + 2, 1, 1, 0, 0, 0, 'UTC')
    );
  return query select * from public.usage_add(0, 0, 0, 0);
end;
$$;

-- The backend's role may use the tables. Nobody else gets anything.
grant usage on schema public to service_role;
grant all on table public.cache, public.jobs, public.job_parts, public.rate, public.usage to service_role;
revoke all on table public.cache, public.jobs, public.job_parts, public.rate, public.usage from anon, authenticated;

-- The functions are for the backend only.
revoke execute on function public.cache_get(text[]) from public, anon, authenticated;
revoke execute on function public.cache_set(jsonb, double precision) from public, anon, authenticated;
revoke execute on function public.cache_take(text) from public, anon, authenticated;
revoke execute on function public.cache_claim(text, double precision) from public, anon, authenticated;
revoke execute on function public.rate_reserve(int, int) from public, anon, authenticated;
revoke execute on function public.job_claim(text, double precision) from public, anon, authenticated;
revoke execute on function public.usage_add(int, int, int, bigint) from public, anon, authenticated;
revoke execute on function public.daily_cleanup() from public, anon, authenticated;
grant execute on function public.cache_get(text[]) to service_role;
grant execute on function public.cache_set(jsonb, double precision) to service_role;
grant execute on function public.cache_take(text) to service_role;
grant execute on function public.cache_claim(text, double precision) to service_role;
grant execute on function public.rate_reserve(int, int) to service_role;
grant execute on function public.job_claim(text, double precision) to service_role;
grant execute on function public.usage_add(int, int, int, bigint) to service_role;
grant execute on function public.daily_cleanup() to service_role;


-- Goals sealed onchain ("Seal it onchain"). One row per wallet and recap year, written only
-- after the backend saw the transaction land on Solana. A wallet seals once: the first row stays.
-- daily_cleanup (above) removes a row on 1 January two years after its recap year.
-- Everything in a row is public on Solana already. Next year's Purrfolio finds the promise by
-- the wallet and checks the signature onchain.
create table if not exists public.promises (
  wallet text not null,
  year int not null,
  goal text not null,
  signature text not null,
  created_at timestamptz not null default now(),
  primary key (wallet, year)
);

-- How many transactions a wallet was handed to seal its goal. Our fee payer pays for each one
-- that lands, so a wallet gets only a few tries, for good.
create table if not exists public.seal_tries (
  wallet text primary key,
  used int not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.promises enable row level security;
alter table public.seal_tries enable row level security;

-- Counts one more try for this wallet when it has one left. The row is locked while it is
-- read, so two calls at once cannot both take the last try.
create or replace function public.seal_reserve(who text, tries int)
returns boolean
language plpgsql
as $$
declare
  mine int;
begin
  insert into public.seal_tries (wallet, used) values (who, 0) on conflict do nothing;
  select s.used into mine from public.seal_tries s where s.wallet = who for update;
  if mine >= tries then
    return false;
  end if;
  update public.seal_tries s set used = s.used + 1, updated_at = now() where s.wallet = who;
  return true;
end;
$$;

-- Gives a try back: the backend could not build the transaction.
create or replace function public.seal_release(who text)
returns void
language sql
as $$
  update public.seal_tries s set used = greatest(0, s.used - 1), updated_at = now() where s.wallet = who;
$$;

grant all on table public.promises, public.seal_tries to service_role;
revoke all on table public.promises, public.seal_tries from anon, authenticated;
revoke execute on function public.seal_reserve(text, int) from public, anon, authenticated;
revoke execute on function public.seal_release(text) from public, anon, authenticated;
grant execute on function public.seal_reserve(text, int) to service_role;
grant execute on function public.seal_release(text) to service_role;

-- Since 14 Dec 2026 (supabase/2026-12-security.sql). recap_admit (six arguments), seal_reserve
-- and seal_release above are the ones of the code before; they can go once no deployment calls them.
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


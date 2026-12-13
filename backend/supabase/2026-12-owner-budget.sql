-- The day's Coingecko calls of each signed in wallet (Foxy, 13 Dec 2026). Run in the Supabase SQL
-- editor BEFORE the code that uses it is pushed, and AFTER 2026-12-waiting-recaps.sql (its
-- daily_cleanup is the one from that file, with one more line). Safe to run more than once.
-- Undo: at the end of this file.
--
-- What it keeps: the signed in wallet, the UTC day and how many calls its recaps took that day.
-- daily_cleanup removes a row when it is three days old. The server refuses a new recap of a
-- wallet past 1,000 calls in a day (reason 'daily') and stops a recap at what is left of it.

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

-- As in 2026-12-waiting-recaps.sql, with the owner_calls line.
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

revoke execute on function public.owner_calls_add(text, int) from public, anon, authenticated;
grant execute on function public.owner_calls_add(text, int) to service_role;

-- Undo (after the code that uses it is rolled back):
--   drop function if exists public.owner_calls_add(text, int);
--   drop table if exists public.owner_calls;
--   and run daily_cleanup from 2026-12-waiting-recaps.sql again.

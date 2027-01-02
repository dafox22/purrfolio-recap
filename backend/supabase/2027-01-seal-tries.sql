-- The counter of seal tries goes on the day the privacy page names (2 Jan 2027). Run in the
-- Supabase SQL editor. No code depends on it. Safe to run more than once. Undo: at the end.
--
-- What changes: one rule of daily_cleanup. Recap 2026 stays open all through 2027. A wallet that
-- tried to seal on 1 April 2027 or later and never did would have kept its counter until
-- 1 January 2029. Now it goes from 1 January 2028, like every other counter of the 2026 recap.
-- Nothing is removed by running this file, only the function is replaced.

-- As in schema.sql.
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

-- Who may run it stays as it was.
revoke execute on function public.daily_cleanup() from public, anon, authenticated;
grant execute on function public.daily_cleanup() to service_role;

-- Undo: run the function as it was before:
--   create or replace function public.daily_cleanup()
--   returns table (recaps bigint, bot_hits bigint, calls bigint, ms bigint)
--   language plpgsql
--   as $$
--   declare
--     recaps_kept_until constant timestamptz := timestamptz '2027-01-01 00:00:00+00';
--   begin
--     delete from public.cache c where c.expires_at < now();
--     delete from public.jobs j
--     where j.created_at < now() - interval '2 days'
--       and (j.status <> 'waiting' or j.created_at < now() - interval '40 days')
--       and (
--         now() >= recaps_kept_until
--         or (j.status <> 'ready' and j.story is null)
--         or exists (
--           select 1 from public.jobs n
--           where n.owner = j.owner and n.key = j.key and n.status = 'ready' and n.created_at > j.created_at
--         )
--       );
--     delete from public.rate r where r.minute < floor(extract(epoch from now()) / 60) - 60;
--     -- The day's calls of each signed in wallet: today and the two days before.
--     delete from public.owner_calls o where o.day < current_date - 2;
--     -- The marks of added wallets (table owner_marks) go with the recaps: kept to the end of the
--     -- recap year, after that for 2 days.
--     delete from public.owner_marks m where now() >= recaps_kept_until and m.created_at < now() - interval '2 days';
--     -- The note of a sealed goal (table promises, further down) is kept to the end of the year
--     -- after its recap year: a goal of the 2026 recap goes from 1 January 2028. The wallet's
--     -- counter of tries goes with it, unless the wallet has a newer promise that still stands. A
--     -- counter of a wallet that never sealed goes by the same day, counted from its last try (a
--     -- try before April belongs to the recap of the year before). The Recap privacy page names
--     -- the day: change both together.
--     with gone as (
--       delete from public.promises p
--       where now() >= make_timestamptz(p.year + 2, 1, 1, 0, 0, 0, 'UTC')
--       returning p.wallet
--     )
--     delete from public.seal_tries s
--     where (
--         s.wallet in (select g.wallet from gone g)
--         or now() >= make_timestamptz(extract(year from (s.updated_at at time zone 'UTC') - interval '3 months')::int + 2, 1, 1, 0, 0, 0, 'UTC')
--       )
--       and not exists (
--         select 1 from public.promises p
--         where p.wallet = s.wallet and now() < make_timestamptz(p.year + 2, 1, 1, 0, 0, 0, 'UTC')
--       );
--     return query select * from public.usage_add(0, 0, 0, 0);
--   end;
--   $$;

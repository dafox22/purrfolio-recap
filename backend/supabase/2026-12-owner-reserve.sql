-- The day's calls of a signed in wallet, reserved before they are made (Foxy, 13 Dec 2026;
-- backend/src/owner-budget.ts). Before, the calls were added when a recap ended, so five recaps
-- of one wallet started at once each saw nothing spent. Run in the Supabase SQL editor BEFORE the
-- code that uses it is pushed, and AFTER 2026-12-owner-budget.sql. Safe to run more than once.
-- No new table and no new data: the same rows of owner_calls (wallet, day, count).
-- Undo:
--   drop function if exists public.owner_calls_reserve(text, int, int);
--   drop function if exists public.owner_calls_release(text, date, int);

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

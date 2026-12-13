-- Sign in without a database write for every nonce (Foxy, 13 Dec 2026; backend/src/auth.ts).
-- The nonce is now signed by the server and carries its expiry, so /auth/challenge writes
-- nothing. Only a sign in with a good signature writes, once, that its nonce is used: this
-- function. Run in the Supabase SQL editor BEFORE the code that uses it is pushed. Safe to run
-- more than once. No new table: the mark is a row of public.cache, kept a little past the
-- nonce's expiry and removed with the other expired cache rows.
-- Undo: drop function if exists public.cache_claim(text, double precision);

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

revoke execute on function public.cache_claim(text, double precision) from public, anon, authenticated;
grant execute on function public.cache_claim(text, double precision) to service_role;

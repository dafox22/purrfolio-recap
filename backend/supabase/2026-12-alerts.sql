-- Numbers for the Telegram alerts (Foxy, 13 Dec 2026; backend/src/alerts.ts). Run in the Supabase
-- SQL editor BEFORE the code that uses it is pushed, and AFTER 2026-12-owner-budget.sql. Safe to
-- run more than once. Only counts leave the database: no wallet, no account.
-- The server asks at most every 5 minutes for each instance, and only with TELEGRAM_BOT_TOKEN and
-- TELEGRAM_CHAT_ID set.
-- Undo: drop function public.alert_counts(int); drop index public.jobs_created;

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

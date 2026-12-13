-- The place in line. Every waiting phone asks for its job every few seconds, and each answer
-- counts the unfinished jobs asked for earlier that are still alive (SupabaseJobStore.ahead):
--   status in ('queued', 'running') and id <> $1 and created_at < $2 and touched_at >= $3
-- Without an index that reads the whole jobs table, finished recaps included, every time.
-- This index holds only unfinished jobs, so it stays small however many recaps are finished, and
-- the count is read from the index alone.
-- Safe to run more than once. Undo: drop index if exists public.jobs_in_line;
create index if not exists jobs_in_line on public.jobs (created_at) include (touched_at)
  where status in ('queued', 'running');

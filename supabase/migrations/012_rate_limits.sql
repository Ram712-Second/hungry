-- 012_rate_limits — fixed-window rate limiter for the public customer functions
-- Source: backend spec §15 (public Edge Functions, "add rate limiting, for example
-- 10 requests per minute per IP").
--
-- Edge Function isolates do not share memory, so an in-process counter would not
-- hold. This keeps the window in a table so the limit survives across isolates.
-- The table has RLS on with no policy: only the service role (Edge Functions)
-- can touch it.

create table rate_limits (
  bucket_key text primary key,               -- e.g. 'get-menu:203.0.113.7'
  window_started_at timestamptz not null default now(),
  hits integer not null default 0
);

alter table rate_limits enable row level security;

-- Returns true when the caller is still allowed, false once over the limit.
create or replace function hit_rate_limit(
  p_key text, p_limit integer, p_window_seconds integer
) returns boolean
language plpgsql security definer set search_path = public as $$
declare h integer;
begin
  insert into rate_limits (bucket_key, window_started_at, hits)
  values (p_key, now(), 1)
  on conflict (bucket_key) do update
    set hits = case
          when rate_limits.window_started_at < now() - make_interval(secs => p_window_seconds)
          then 1 else rate_limits.hits + 1
        end,
        window_started_at = case
          when rate_limits.window_started_at < now() - make_interval(secs => p_window_seconds)
          then now() else rate_limits.window_started_at
        end
  returning hits into h;
  return h <= p_limit;
end $$;

revoke all on function hit_rate_limit(text, integer, integer) from public;
grant execute on function hit_rate_limit(text, integer, integer) to service_role;

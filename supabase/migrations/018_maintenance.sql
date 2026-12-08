-- 018_maintenance — OTP/rate-limit housekeeping
-- Source: backend spec §15.1 (OTP expires in 5 minutes, 5 attempts), §15
--         (rate limiting), §22 (free-tier housekeeping)
--
-- Small scheduled jobs that keep the two transient tables from growing without
-- bound. Neither job touches business data.

create index if not exists idx_otp_lookup
  on otp_codes (business_id, phone, created_at desc);

create or replace function cleanup_expired_otps() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from otp_codes
   where expires_at < now() - interval '1 hour'
      or verified_at < now() - interval '1 day';
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function cleanup_rate_limits() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from rate_limits
   where window_started_at < now() - interval '1 day';
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function cleanup_expired_otps() from public;
revoke all on function cleanup_rate_limits() from public;
grant execute on function cleanup_expired_otps() to service_role;
grant execute on function cleanup_rate_limits() to service_role;

-- cron.schedule upserts by job name, so this is safe to re-run.
select cron.schedule('cleanup-expired-otps', '15 * * * *', 'select cleanup_expired_otps()');
select cron.schedule('cleanup-rate-limits', '35 * * * *', 'select cleanup_rate_limits()');

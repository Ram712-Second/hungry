-- 024_hardening — advisor follow-ups
-- Source: Supabase database advisors after the first deployment.
--
-- 1. Test result tables created by supabase/tests are not API data; lock them.
-- 2. set_updated_at is a trigger function: pin its search_path and revoke it
--    from the API roles.
-- 3. Trigger-only SECURITY DEFINER functions do not need EXECUTE for anon or
--    authenticated. The helper functions are still executable by authenticated
--    because RLS policies call them.

create or replace function set_updated_at() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end $$;

revoke all on function set_updated_at() from public;
revoke all on function set_updated_at() from anon, authenticated;

-- Trigger functions are fired by the system; no API role needs EXECUTE.
revoke all on function guard_business_privileged_columns() from public;
revoke all on function guard_profile_privileged_columns() from public;
revoke all on function guard_daily_availability_staff() from public;
revoke all on function log_settings_changes() from public;
revoke all on function trigger_reconcile_payments() from public;

revoke all on function guard_business_privileged_columns() from anon, authenticated;
revoke all on function guard_profile_privileged_columns() from anon, authenticated;
revoke all on function guard_daily_availability_staff() from anon, authenticated;
revoke all on function log_settings_changes() from anon, authenticated;
revoke all on function trigger_reconcile_payments() from anon, authenticated;

-- Customers never call the RLS helpers directly; signed-in users still can
-- because the policies call them.
revoke all on function current_business_id() from public;
revoke all on function current_app_role() from public;
revoke all on function is_superadmin() from public;
revoke all on function india_today() from public;

grant execute on function current_business_id() to authenticated, service_role;
grant execute on function current_app_role() to authenticated, service_role;
grant execute on function is_superadmin() to authenticated, service_role;
grant execute on function india_today() to authenticated, service_role;

-- The test result tables are created on demand by the SQL test files. If they
-- already exist on this project, lock them down too.
do $$
begin
  if to_regclass('public.loyalty_test_results') is not null then
    execute 'alter table public.loyalty_test_results enable row level security';
    execute 'revoke all on public.loyalty_test_results from anon, authenticated';
  end if;
  if to_regclass('public.payment_test_results') is not null then
    execute 'alter table public.payment_test_results enable row level security';
    execute 'revoke all on public.payment_test_results from anon, authenticated';
  end if;
  if to_regclass('public.rls_test_results') is not null then
    execute 'alter table public.rls_test_results enable row level security';
    execute 'revoke all on public.rls_test_results from anon, authenticated';
  end if;
end $$;

notify pgrst, 'reload schema';

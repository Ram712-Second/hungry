-- 021_grants — schema privileges for the Supabase API roles
-- Source: Supabase convention; backend spec §13 (RLS is the security boundary)
--
-- The tables were created by the migration role without the usual default
-- privileges for the API roles, so PostgREST returned
-- "permission denied for table outlets". These grants restore the standard
-- Supabase setup: the API roles may use the tables, and Row Level Security
-- (migration 007) decides which rows they can actually see or change.
--
-- Function privileges are deliberately NOT blanket-granted here. The internal
-- SECURITY DEFINER functions (mark_order_paid, process_loyalty, next_token,
-- Vault readers, ...) were revoked from anon/authenticated in migrations 008,
-- 013 and 015 and must stay service-role only.

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public
  to anon, authenticated, service_role;
grant usage, select on all sequences in schema public
  to anon, authenticated, service_role;

-- Future tables created by migrations get the same treatment.
alter default privileges in schema public
  grant select, insert, update, delete on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to anon, authenticated, service_role;

-- The RLS helper functions are called by policies for signed-in users.
grant execute on function current_business_id() to authenticated, service_role;
grant execute on function current_app_role() to authenticated, service_role;
grant execute on function is_superadmin() to authenticated, service_role;
grant execute on function india_today() to authenticated, service_role;

notify pgrst, 'reload schema';

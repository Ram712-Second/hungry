-- 007_rls — helper functions, Row Level Security and policies
-- Source: backend spec §13 (helpers 13.1, enable 13.2, policy matrix 13.4, extra 13.5)
--
-- A table with RLS on and no policy is readable/writable by nobody except the
-- service role (used inside Edge Functions). That is intentional for
-- business_secrets, token_counters, webhook_events and otp_codes.

-- ------------------------------------------------------------ 13.1 helper functions
create or replace function current_business_id() returns uuid
language sql stable security definer set search_path = public as $$
  select business_id from profiles where id = auth.uid() and is_active
$$;

create or replace function current_app_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and is_active
$$;

create or replace function is_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_app_role() = 'superadmin', false)
$$;

-- ------------------------------------------------------------ 13.2 enable RLS
alter table plans enable row level security;
alter table businesses enable row level security;
alter table business_settings enable row level security;
alter table settings_history enable row level security;
alter table business_secrets enable row level security;
alter table subscriptions enable row level security;
alter table profiles enable row level security;
alter table audit_logs enable row level security;
alter table outlets enable row level security;
alter table categories enable row level security;
alter table menu_items enable row level security;
alter table daily_availability enable row level security;
alter table customers enable row level security;
alter table token_counters enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table payments enable row level security;
alter table webhook_events enable row level security;
alter table otp_codes enable row level security;
alter table loyalty_accounts enable row level security;
alter table loyalty_daily_log enable row level security;
alter table loyalty_rewards enable row level security;

-- ------------------------------------------------------------ 13.3/13.4 policies

-- plans: everyone signed in can read; only superadmin writes.
create policy plans_select on plans for select to authenticated using (true);
create policy plans_write on plans for all to authenticated
  using (is_superadmin()) with check (is_superadmin());

-- businesses: owner/staff read own; owner updates own; superadmin full.
create policy businesses_select on businesses for select to authenticated
  using (id = current_business_id() or is_superadmin());
create policy businesses_insert on businesses for insert to authenticated
  with check (is_superadmin());
create policy businesses_update on businesses for update to authenticated
  using ((id = current_business_id() and current_app_role() = 'owner') or is_superadmin())
  with check ((id = current_business_id() and current_app_role() = 'owner') or is_superadmin());
create policy businesses_delete on businesses for delete to authenticated
  using (is_superadmin());

-- business_settings: owner read+update own; staff read; superadmin all.
create policy business_settings_select on business_settings for select to authenticated
  using (business_id = current_business_id() or is_superadmin());
create policy business_settings_write on business_settings for all to authenticated
  using ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin())
  with check ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin());

-- settings_history: owner/superadmin read; rows are written by the trigger below.
create policy settings_history_select on settings_history for select to authenticated
  using (business_id = current_business_id() or is_superadmin());

-- subscriptions: owner read own; superadmin all.
create policy subscriptions_select on subscriptions for select to authenticated
  using (business_id = current_business_id() or is_superadmin());
create policy subscriptions_write on subscriptions for all to authenticated
  using (is_superadmin()) with check (is_superadmin());

-- profiles: read own row / own business; owner manages staff only; superadmin all.
create policy profiles_select on profiles for select to authenticated
  using (id = auth.uid() or business_id = current_business_id() or is_superadmin());
create policy profiles_insert on profiles for insert to authenticated
  with check (
    is_superadmin()
    or (business_id = current_business_id() and current_app_role() = 'owner' and role = 'staff')
  );
create policy profiles_update on profiles for update to authenticated
  using (
    id = auth.uid()
    or is_superadmin()
    or (business_id = current_business_id() and current_app_role() = 'owner' and role = 'staff')
  )
  with check (
    id = auth.uid()
    or is_superadmin()
    or (business_id = current_business_id() and current_app_role() = 'owner' and role = 'staff')
  );
create policy profiles_delete on profiles for delete to authenticated
  using (
    is_superadmin()
    or (business_id = current_business_id() and current_app_role() = 'owner' and role = 'staff')
  );

-- audit_logs: owner/superadmin read; rows are written by functions.
create policy audit_logs_select on audit_logs for select to authenticated
  using (business_id = current_business_id() or is_superadmin());

-- outlets / categories / menu_items: owner all own; staff read; superadmin all.
create policy outlets_select on outlets for select to authenticated
  using (business_id = current_business_id() or is_superadmin());
create policy outlets_write on outlets for all to authenticated
  using ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin())
  with check ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin());

create policy categories_select on categories for select to authenticated
  using (business_id = current_business_id() or is_superadmin());
create policy categories_write on categories for all to authenticated
  using ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin())
  with check ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin());

create policy menu_items_select on menu_items for select to authenticated
  using (business_id = current_business_id() or is_superadmin());
create policy menu_items_write on menu_items for all to authenticated
  using ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin())
  with check ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin());

-- daily_availability: staff may toggle sold-out; owner full; superadmin all.
create policy daily_availability_select on daily_availability for select to authenticated
  using (business_id = current_business_id() or is_superadmin());
create policy daily_availability_insert on daily_availability for insert to authenticated
  with check ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin());
create policy daily_availability_update on daily_availability for update to authenticated
  using (business_id = current_business_id() or is_superadmin())
  with check (business_id = current_business_id() or is_superadmin());
create policy daily_availability_delete on daily_availability for delete to authenticated
  using ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin());

-- customers: owner/superadmin read only.
create policy customers_select on customers for select to authenticated
  using (business_id = current_business_id() or is_superadmin());

-- loyalty tables: owner/superadmin read only.
create policy loyalty_accounts_select on loyalty_accounts for select to authenticated
  using (business_id = current_business_id() or is_superadmin());
create policy loyalty_daily_log_select on loyalty_daily_log for select to authenticated
  using (business_id = current_business_id() or is_superadmin());
create policy loyalty_rewards_select on loyalty_rewards for select to authenticated
  using (business_id = current_business_id() or is_superadmin());

-- orders / order_items / payments: owner and staff read own business; writes by functions.
create policy orders_select on orders for select to authenticated
  using (business_id = current_business_id() or is_superadmin());
create policy order_items_select on order_items for select to authenticated
  using (business_id = current_business_id() or is_superadmin());
create policy payments_select on payments for select to authenticated
  using (business_id = current_business_id() or is_superadmin());

-- business_secrets, token_counters, webhook_events, otp_codes: no policies on purpose.

-- ------------------------------------------------------------ 13.5 extra protections

-- Block non-superadmins from changing privileged business columns.
create or replace function guard_business_privileged_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_superadmin() then
    return new;
  end if;
  if new.status is distinct from old.status
     or new.plan_id is distinct from old.plan_id
     or new.feature_flags is distinct from old.feature_flags then
    raise exception 'not allowed to change status, plan or feature flags';
  end if;
  return new;
end $$;

create trigger trg_businesses_guard before update on businesses
  for each row execute function guard_business_privileged_columns();

-- Write one settings_history row for each changed column.
create or replace function log_settings_changes() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
  k text;
begin
  for k in select jsonb_object_keys(n) loop
    if k in ('updated_at', 'updated_by') then
      continue;
    end if;
    if o -> k is distinct from n -> k then
      insert into settings_history (business_id, changed_by, setting_key, old_value, new_value)
      values (new.business_id, coalesce(new.updated_by, auth.uid()), k, o ->> k, n ->> k);
    end if;
  end loop;
  return new;
end $$;

create trigger trg_settings_history after update on business_settings
  for each row execute function log_settings_changes();

-- Storage: only owners may write under a folder named with their business_id.
create policy assets_owner_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'assets'
    and (storage.foldername(name))[1] = public.current_business_id()::text
    and public.current_app_role() = 'owner'
  );
create policy assets_owner_update on storage.objects for update to authenticated
  using (
    bucket_id = 'assets'
    and (storage.foldername(name))[1] = public.current_business_id()::text
    and public.current_app_role() = 'owner'
  );
create policy assets_owner_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'assets'
    and (storage.foldername(name))[1] = public.current_business_id()::text
    and public.current_app_role() = 'owner'
  );

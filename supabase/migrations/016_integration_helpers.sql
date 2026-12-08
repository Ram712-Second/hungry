-- 016_integration_helpers — reporting, realtime and extra guards
-- Source: backend spec §13.4/§13.5 (policies, extra protections), §17 (Realtime),
--         §18 (report queries), §20 (frontend services)
--
-- This file replaces an earlier, corrupted draft. Everything here is safe to
-- re-run on a fresh database (the objects are created or replaced).
--
-- 1. Report functions. They are `security invoker`, so Row Level Security
--    limits every number to the caller's own business. The platform totals
--    function additionally checks is_superadmin() and returns no rows otherwise.
-- 2. Realtime on `orders` for the kitchen board (idempotent).
-- 3. A profile guard: a signed-in user may change their own name, but never
--    their role, business or active flag. An owner may deactivate staff.
-- 4. log_audit(), the only way a browser-side service writes an audit row.

-- ------------------------------------------------------------------ 0. helper
-- "Today" for reports and the UI always means Asia/Kolkata, never the server
-- clock or UTC.
create or replace function india_today() returns date
language sql stable set search_path = public as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;
grant execute on function india_today() to authenticated, service_role;

-- ------------------------------------------------------------------ 1. reports
-- Sales by day (India date). RLS scopes this to the caller's business.
create or replace function report_sales_by_day(p_from date, p_to date)
returns table (day date, orders integer, sales_paise bigint)
language sql stable security invoker set search_path = public as $$
  select (o.paid_at at time zone 'Asia/Kolkata')::date as day,
         count(*)::integer as orders,
         coalesce(sum(o.total_paise), 0)::bigint as sales_paise
    from orders o
   where o.status in ('paid', 'preparing', 'ready', 'collected')
     and o.paid_at is not null
     and (o.paid_at at time zone 'Asia/Kolkata')::date between p_from and p_to
   group by 1
   order by 1
$$;

-- Top items by units sold.
create or replace function report_top_items(p_from date, p_to date)
returns table (name text, units integer, sales_paise bigint)
language sql stable security invoker set search_path = public as $$
  select oi.name_snapshot as name,
         sum(oi.quantity)::integer as units,
         coalesce(sum(oi.quantity * oi.unit_price_paise), 0)::bigint as sales_paise
    from order_items oi
    join orders o on o.id = oi.order_id
   where o.status in ('paid', 'preparing', 'ready', 'collected')
     and o.paid_at is not null
     and (o.paid_at at time zone 'Asia/Kolkata')::date between p_from and p_to
   group by 1
   order by 2 desc, 1
   limit 50
$$;

-- Orders per hour of the India business day.
create or replace function report_orders_per_hour(p_from date, p_to date)
returns table (hour integer, orders integer)
language sql stable security invoker set search_path = public as $$
  select extract(hour from o.paid_at at time zone 'Asia/Kolkata')::integer as hour,
         count(*)::integer as orders
    from orders o
   where o.status in ('paid', 'preparing', 'ready', 'collected')
     and o.paid_at is not null
     and (o.paid_at at time zone 'Asia/Kolkata')::date between p_from and p_to
   group by 1
   order by 1
$$;

-- Captured payments grouped by method.
create or replace function report_payment_methods(p_from date, p_to date)
returns table (method text, orders integer, sales_paise bigint)
language sql stable security invoker set search_path = public as $$
  select coalesce(nullif(p.method, ''), 'unknown') as method,
         count(*)::integer as orders,
         coalesce(sum(p.amount_paise), 0)::bigint as sales_paise
    from payments p
   where p.status = 'captured'
     and p.captured_at is not null
     and (p.captured_at at time zone 'Asia/Kolkata')::date between p_from and p_to
   group by 1
   order by 2 desc
$$;

-- One-row loyalty summary for the reports and loyalty pages.
create or replace function report_loyalty(p_from date, p_to date)
returns table (
  stamps_given integer,
  rewards_earned integer,
  rewards_redeemed integer,
  rewards_expired integer,
  rewards_given_value_paise bigint
)
language sql stable security invoker set search_path = public as $$
  select
    coalesce((
      select sum(oi.quantity)::integer
        from order_items oi
        join orders o on o.id = oi.order_id
       where o.status in ('paid', 'preparing', 'ready', 'collected')
         and o.paid_at is not null
         and (o.paid_at at time zone 'Asia/Kolkata')::date between p_from and p_to
         and oi.counts_for_loyalty
         and not oi.is_free_reward
    ), 0) as stamps_given,
    coalesce((
      select count(*)::integer
        from loyalty_rewards r
       where (r.earned_at at time zone 'Asia/Kolkata')::date between p_from and p_to
    ), 0) as rewards_earned,
    coalesce((
      select count(*)::integer
        from loyalty_rewards r
       where r.status = 'redeemed'
         and r.redeemed_at is not null
         and (r.redeemed_at at time zone 'Asia/Kolkata')::date between p_from and p_to
    ), 0) as rewards_redeemed,
    coalesce((
      select count(*)::integer
        from loyalty_rewards r
       where r.status = 'expired'
         and (r.earned_at at time zone 'Asia/Kolkata')::date between p_from and p_to
    ), 0) as rewards_expired,
    coalesce((
      select sum(o.discount_paise)
        from orders o
       where o.status in ('paid', 'preparing', 'ready', 'collected')
         and o.paid_at is not null
         and (o.paid_at at time zone 'Asia/Kolkata')::date between p_from and p_to
    ), 0)::bigint as rewards_given_value_paise
$$;

-- Platform-wide totals for the superadmin dashboard. Security invoker + RLS,
-- with an explicit superadmin gate so nobody else can read them.
create or replace function report_platform_totals(p_from date, p_to date)
returns table (
  total_businesses integer,
  active_outlets integer,
  orders_today integer,
  platform_sales_paise bigint,
  monthly_subscription_paise bigint
)
language plpgsql stable security invoker set search_path = public as $$
begin
  if not is_superadmin() then
    return;
  end if;

  return query
  select
    (select count(*)::integer from businesses) as total_businesses,
    (select count(*)::integer from outlets where is_open) as active_outlets,
    (select count(*)::integer from orders
      where status in ('paid', 'preparing', 'ready', 'collected')
        and order_date between p_from and p_to) as orders_today,
    (select coalesce(sum(total_paise), 0)::bigint from orders
      where status in ('paid', 'preparing', 'ready', 'collected')) as platform_sales_paise,
    (select coalesce(sum(pl.price_paise_monthly), 0)::bigint
       from subscriptions s
       join plans pl on pl.id = s.plan_id
      where s.status = 'active') as monthly_subscription_paise;
end $$;

grant execute on function report_sales_by_day(date, date) to authenticated, service_role;
grant execute on function report_top_items(date, date) to authenticated, service_role;
grant execute on function report_orders_per_hour(date, date) to authenticated, service_role;
grant execute on function report_payment_methods(date, date) to authenticated, service_role;
grant execute on function report_loyalty(date, date) to authenticated, service_role;
grant execute on function report_platform_totals(date, date) to authenticated, service_role;

-- ------------------------------------------------------------------ 2. realtime
-- The kitchen board subscribes to orders. Adding a table twice raises an error,
-- so only add it when it is not already published.
do $$
begin
  if not exists (
    select 1
      from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'orders'
  ) then
    execute 'alter publication supabase_realtime add table orders';
  end if;
end $$;

-- ------------------------------------------------------------------ 3. profile guard
-- Anyone may edit their own name; only a superadmin may move a profile between
-- businesses or change a role. An owner may deactivate staff in their business.
create or replace function guard_profile_privileged_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_superadmin() then
    return new;
  end if;

  if new.role is distinct from old.role
     or new.business_id is distinct from old.business_id then
    raise exception 'not allowed to change role or business';
  end if;

  if new.is_active is distinct from old.is_active then
    if not (
      old.role = 'staff'
      and old.business_id = current_business_id()
      and current_app_role() = 'owner'
    ) then
      raise exception 'not allowed to change the active flag';
    end if;
  end if;

  return new;
end $$;

drop trigger if exists trg_profiles_guard on profiles;
create trigger trg_profiles_guard before update on profiles
  for each row execute function guard_profile_privileged_columns();

-- ------------------------------------------------------------------ 4. audit writer
-- Browser-side services cannot insert audit_logs directly (there is no insert
-- policy on purpose). This RPC records an action for the caller's own business,
-- or for any business when the caller is a superadmin.
create or replace function log_audit(
  p_business uuid,
  p_action text,
  p_details jsonb default '{}'::jsonb
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (
    is_superadmin()
    or (p_business is not null and p_business = current_business_id())
  ) then
    raise exception 'not_authorised';
  end if;

  insert into audit_logs (business_id, actor_id, action, details)
  values (p_business, auth.uid(), p_action, coalesce(p_details, '{}'::jsonb));
end $$;

revoke all on function log_audit(uuid, text, jsonb) from public;
grant execute on function log_audit(uuid, text, jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';

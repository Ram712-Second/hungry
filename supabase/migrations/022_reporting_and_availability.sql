-- 022_reporting_and_availability — small reporting + staff guard
-- Source: backend spec §13.4 (staff may only update is_sold_out), §18 (reports)

-- Actual loyalty-item units sold (not stamps, and excluding free rewards).
create or replace function report_loyalty_units(p_from date, p_to date)
returns bigint
language sql stable security invoker set search_path = public as $$
  select coalesce(sum(oi.quantity), 0)::bigint
    from order_items oi
    join orders o on o.id = oi.order_id
   where o.status in ('paid', 'preparing', 'ready', 'collected')
     and o.paid_at is not null
     and (o.paid_at at time zone 'Asia/Kolkata')::date between p_from and p_to
     and oi.counts_for_loyalty
     and not oi.is_free_reward
$$;

grant execute on function report_loyalty_units(date, date) to authenticated, service_role;

-- Staff may toggle sold-out, but must not move an availability row to another
-- outlet/item/date or flip it off the menu. Owners and superadmins keep full
-- control through the existing policies.
create or replace function guard_daily_availability_staff() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if is_superadmin() or current_app_role() = 'owner' then
    return new;
  end if;

  if current_app_role() = 'staff' then
    if new.outlet_id is distinct from old.outlet_id
       or new.item_id is distinct from old.item_id
       or new.business_id is distinct from old.business_id
       or new.date is distinct from old.date
       or new.is_available is distinct from old.is_available then
      raise exception 'staff may only change sold-out status';
    end if;
    return new;
  end if;

  raise exception 'not_authorised';
end $$;

drop trigger if exists trg_daily_availability_guard on daily_availability;
create trigger trg_daily_availability_guard before update on daily_availability
  for each row execute function guard_daily_availability_staff();

notify pgrst, 'reload schema';

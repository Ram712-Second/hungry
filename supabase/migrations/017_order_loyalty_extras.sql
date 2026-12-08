-- 017_order_loyalty_extras — per-order stamp result + target-change handling
-- Source: backend spec §9 (editable settings), §14.2 (loyalty), §21 case 16
--
-- 1. `orders.stamps_earned` records how many stamps an order actually added.
--    The customer status page can then show the real number even when the
--    daily cap trimmed it or a later order in the same day added none.
-- 2. process_loyalty() is recreated to:
--      * store stamps_earned on the order;
--      * still issue a reward when an owner lowers the target below a
--        customer's current stamps (the reward is issued on the next paid
--        order, exactly as section 9 requires);
--      * remain idempotent through loyalty_processed_at.

alter table orders
  add column if not exists stamps_earned integer not null default 0
  check (stamps_earned >= 0);

create or replace function process_loyalty(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  s business_settings%rowtype;
  q integer := 0;
  logged integer := 0;
  allowed integer := 0;
  acc_id uuid;
  acc_stamps integer := 0;
  issued integer := 0;
begin
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.loyalty_processed_at is not null then return; end if;

  select * into s from business_settings where business_id = o.business_id;

  -- No settings row or loyalty switched off: nothing to add, nothing to issue.
  if not found or not s.loyalty_enabled then
    update orders
       set loyalty_processed_at = now(), stamps_earned = 0
     where id = o.id;
    return;
  end if;

  update orders set loyalty_processed_at = now() where id = o.id;

  select coalesce(sum(quantity), 0) into q
    from order_items
   where order_id = o.id
     and counts_for_loyalty
     and (not is_free_reward or s.free_items_earn_stamps);

  insert into loyalty_accounts (business_id, customer_id)
    values (o.business_id, o.customer_id)
    on conflict (business_id, customer_id) do nothing;

  insert into loyalty_daily_log (business_id, customer_id, log_date, stamps_added)
    values (o.business_id, o.customer_id, o.order_date, 0)
    on conflict (business_id, customer_id, log_date) do nothing;

  select stamps_added into logged
    from loyalty_daily_log
   where business_id = o.business_id
     and customer_id = o.customer_id
     and log_date = o.order_date
     for update;

  allowed := greatest(least(q, s.loyalty_daily_cap - logged), 0);

  if allowed > 0 then
    update loyalty_daily_log
       set stamps_added = stamps_added + allowed
     where business_id = o.business_id
       and customer_id = o.customer_id
       and log_date = o.order_date;
  end if;

  select id, stamps_current into acc_id, acc_stamps
    from loyalty_accounts
   where business_id = o.business_id
     and customer_id = o.customer_id
     for update;

  acc_stamps := acc_stamps + allowed;

  -- Issue every reward the current balance has earned. This also covers the
  -- "target lowered below current stamps" rule even when allowed = 0.
  while acc_stamps >= s.loyalty_target loop
    insert into loyalty_rewards (business_id, customer_id, source_order_id, expires_at)
    values (
      o.business_id,
      o.customer_id,
      o.id,
      case
        when s.loyalty_reward_expiry_days is null then null
        else now() + make_interval(days => s.loyalty_reward_expiry_days)
      end
    );
    acc_stamps := acc_stamps - s.loyalty_target;
    issued := issued + 1;
  end loop;

  update loyalty_accounts
     set stamps_current = acc_stamps,
         stamps_lifetime = stamps_lifetime + allowed,
         updated_at = now()
   where id = acc_id;

  update orders set stamps_earned = allowed where id = o.id;

  if issued > 0 then
    insert into audit_logs (business_id, actor_id, action, details)
    values (
      o.business_id,
      null,
      'loyalty_reward_issued',
      jsonb_build_object('order_id', o.id, 'customer_id', o.customer_id, 'rewards', issued)
    );
  end if;
end $$;

revoke all on function process_loyalty(uuid) from public;
grant execute on function process_loyalty(uuid) to service_role;

notify pgrst, 'reload schema';

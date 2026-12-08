-- 008_functions — token numbers, loyalty, payment marking, status changes, cleanup
-- Source: backend spec §14 (14.1 token, 14.2 loyalty, 14.3 paid, 14.4 status, 14.5 cleanup)
--
-- Every function is SECURITY DEFINER owned by postgres and pins search_path.
-- The internal ones (next_token, process_loyalty, mark_order_paid,
-- mark_order_paid_free, cancel_stale_orders, expire_rewards) are callable only by
-- the service role used inside Edge Functions — never by anon or a logged-in
-- browser. update_order_status is the one function staff may call directly.

-- ---------------------------------------------------------------- 14.1 token numbers
create or replace function next_token(p_outlet uuid, p_date date) returns integer
language plpgsql security definer set search_path = public as $$
declare t integer;
begin
  insert into token_counters (outlet_id, order_date, last_token)
  values (p_outlet, p_date, 1)
  on conflict (outlet_id, order_date)
  do update set last_token = token_counters.last_token + 1
  returning last_token into t;
  return t;
end $$;

-- ---------------------------------------------------------------- 14.2 loyalty
create or replace function process_loyalty(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  s business_settings%rowtype;
  q integer; logged integer; allowed integer; stamps integer;
  acc_id uuid; acc_stamps integer;
begin
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.loyalty_processed_at is not null then return; end if;
  select * into s from business_settings where business_id = o.business_id;
  update orders set loyalty_processed_at = now() where id = o.id;
  if not s.loyalty_enabled then return; end if;

  select coalesce(sum(quantity), 0) into q from order_items
   where order_id = o.id and counts_for_loyalty
     and (not is_free_reward or s.free_items_earn_stamps);
  if q = 0 then return; end if;

  insert into loyalty_accounts (business_id, customer_id)
    values (o.business_id, o.customer_id) on conflict (business_id, customer_id) do nothing;
  insert into loyalty_daily_log (business_id, customer_id, log_date)
    values (o.business_id, o.customer_id, o.order_date) on conflict do nothing;

  select stamps_added into logged from loyalty_daily_log
   where business_id = o.business_id and customer_id = o.customer_id and log_date = o.order_date
   for update;

  allowed := greatest(least(q, s.loyalty_daily_cap - logged), 0);
  if allowed = 0 then return; end if;

  update loyalty_daily_log set stamps_added = stamps_added + allowed
   where business_id = o.business_id and customer_id = o.customer_id and log_date = o.order_date;

  select id, stamps_current into acc_id, acc_stamps from loyalty_accounts
   where business_id = o.business_id and customer_id = o.customer_id for update;

  stamps := acc_stamps + allowed;
  while stamps >= s.loyalty_target loop
    insert into loyalty_rewards (business_id, customer_id, source_order_id, expires_at)
    values (o.business_id, o.customer_id, o.id,
      case when s.loyalty_reward_expiry_days is null then null
           else now() + make_interval(days => s.loyalty_reward_expiry_days) end);
    stamps := stamps - s.loyalty_target;
  end loop;

  update loyalty_accounts
     set stamps_current = stamps, stamps_lifetime = stamps_lifetime + allowed, updated_at = now()
   where id = acc_id;
end $$;

-- ---------------------------------------------------------------- 14.3 mark paid (webhook only)
create or replace function mark_order_paid(
  p_razorpay_order_id text, p_payment_id text, p_amount integer, p_method text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare o orders%rowtype;
begin
  select * into o from orders where razorpay_order_id = p_razorpay_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status <> 'pending_payment' then return o.id; end if;   -- safe to repeat
  if p_amount <> o.total_paise then raise exception 'amount_mismatch'; end if;

  update orders
     set status = 'paid', paid_at = now(), token_number = next_token(o.outlet_id, o.order_date)
   where id = o.id;

  insert into payments (order_id, business_id, razorpay_order_id, razorpay_payment_id,
                        amount_paise, status, method, captured_at)
  values (o.id, o.business_id, p_razorpay_order_id, p_payment_id,
          p_amount, 'captured', p_method, now())
  on conflict (razorpay_payment_id) do nothing;

  if o.reward_id is not null then
    update loyalty_rewards set status = 'redeemed', redeemed_at = now() where id = o.reward_id;
  end if;

  perform process_loyalty(o.id);
  update customers set last_order_at = now() where id = o.customer_id;
  return o.id;
end $$;

-- ---------------------------------------------------------------- 14.3b free-order variant
-- Same steps as mark_order_paid but keyed by the local order id and with no
-- payment row, used when the total is 0 (customer only ordered the free item).
create or replace function mark_order_paid_free(p_order_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare o orders%rowtype;
begin
  select * into o from orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status <> 'pending_payment' then return o.id; end if;   -- safe to repeat
  if o.total_paise <> 0 then raise exception 'not_free_order'; end if;

  update orders
     set status = 'paid', paid_at = now(), token_number = next_token(o.outlet_id, o.order_date)
   where id = o.id;

  if o.reward_id is not null then
    update loyalty_rewards set status = 'redeemed', redeemed_at = now() where id = o.reward_id;
  end if;

  perform process_loyalty(o.id);
  update customers set last_order_at = now() where id = o.customer_id;
  return o.id;
end $$;

-- ---------------------------------------------------------------- 14.4 status changes by staff
create or replace function update_order_status(p_order uuid, p_new order_status) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  r user_role := current_app_role();
  super boolean := is_superadmin();
begin
  select * into o from orders where id = p_order for update;
  if not found then raise exception 'order_not_found'; end if;

  if not (super or o.business_id = current_business_id()) then
    raise exception 'not_authorised';
  end if;

  if o.status = 'paid' and p_new = 'preparing' then
    if not (super or r in ('owner','staff')) then raise exception 'not_allowed'; end if;
    update orders set status = 'preparing' where id = o.id;
  elsif o.status = 'preparing' and p_new = 'ready' then
    if not (super or r in ('owner','staff')) then raise exception 'not_allowed'; end if;
    update orders set status = 'ready', ready_at = now() where id = o.id;
  elsif o.status = 'ready' and p_new = 'collected' then
    if not (super or r in ('owner','staff')) then raise exception 'not_allowed'; end if;
    update orders set status = 'collected', collected_at = now() where id = o.id;
  elsif o.status in ('paid','preparing') and p_new = 'cancelled' then
    if not (super or r = 'owner') then raise exception 'not_allowed'; end if;
    update orders set status = 'cancelled', cancelled_at = now() where id = o.id;
  else
    raise exception 'invalid_transition % -> %', o.status, p_new;
  end if;

  insert into audit_logs (business_id, actor_id, action, details)
  values (o.business_id, auth.uid(), 'order_status_change',
          jsonb_build_object('order_id', o.id, 'from', o.status, 'to', p_new));
end $$;

-- ---------------------------------------------------------------- 14.5 cleanup
create or replace function cancel_stale_orders() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with stale as (
    update orders o set status = 'cancelled', cancelled_at = now()
      from business_settings s
     where s.business_id = o.business_id
       and o.status = 'pending_payment'
       and o.created_at < now() - make_interval(mins => s.pending_order_timeout_minutes)
    returning o.id, o.reward_id
  ), freed as (
    update loyalty_rewards r set status = 'available', reserved_order_id = null
      from stale where r.id = stale.reward_id and r.status = 'reserved'
    returning r.id
  )
  select count(*) into n from stale;
  return n;
end $$;

create or replace function expire_rewards() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update loyalty_rewards set status = 'expired'
   where status = 'available' and expires_at is not null and expires_at < now();
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- execute privileges
-- Lock the internal functions down to the service role only (Edge Functions).
-- anon and authenticated must never be able to call mark_order_paid etc.
revoke all on function next_token(uuid, date)                         from public;
revoke all on function process_loyalty(uuid)                          from public;
revoke all on function mark_order_paid(text, text, integer, text)     from public;
revoke all on function mark_order_paid_free(uuid)                     from public;
revoke all on function cancel_stale_orders()                          from public;
revoke all on function expire_rewards()                               from public;

grant execute on function next_token(uuid, date)                      to service_role;
grant execute on function process_loyalty(uuid)                       to service_role;
grant execute on function mark_order_paid(text, text, integer, text)  to service_role;
grant execute on function mark_order_paid_free(uuid)                  to service_role;
grant execute on function cancel_stale_orders()                       to service_role;
grant execute on function expire_rewards()                            to service_role;

-- Staff move orders along; the function does its own business + role checks.
revoke all on function update_order_status(uuid, order_status)        from public;
grant execute on function update_order_status(uuid, order_status)     to authenticated, service_role;

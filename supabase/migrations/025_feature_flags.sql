-- 025_feature_flags — enforce the superadmin business feature flags
-- Source: design §9 ("Superadmin feature flags per plan can switch individual
--         settings on or off, for example loyalty only on paid plans").
--
-- `businesses.feature_flags` is a jsonb object managed from the superadmin
-- business detail page. Until now it was stored but never read. This migration
-- makes the `loyalty` flag authoritative without changing existing businesses:
-- a missing key means "enabled", so the seeded business ({} flags) keeps its
-- current loyalty behaviour. An explicit false disables new stamps and hides the
-- public loyalty banner; already-earned rewards stay valid and redeemable.

create or replace function business_feature_enabled(p_business uuid, p_flag text)
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (
      select case
               when feature_flags ? p_flag then (feature_flags ->> p_flag)::boolean
               else true
             end
        from businesses
       where id = p_business
    ),
    true
  )
$$;

revoke all on function business_feature_enabled(uuid, text) from public;
grant execute on function business_feature_enabled(uuid, text) to service_role;

-- process_loyalty from 008, with the feature-flag check added after the
-- business settings check. Everything else is unchanged.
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
  if not business_feature_enabled(o.business_id, 'loyalty') then return; end if;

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

-- Keep the same execute privileges as 008 (service role only).
revoke all on function process_loyalty(uuid) from public;
grant execute on function process_loyalty(uuid) to service_role;

notify pgrst, 'reload schema';

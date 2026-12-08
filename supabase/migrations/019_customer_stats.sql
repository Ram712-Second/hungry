-- 019_customer_stats — one-row loyalty aggregates for lookup-loyalty
-- Source: backend spec §15.1 (lookup-loyalty) and §6.5 of the frontend guide
--
-- The public loyalty lookup must never return names or a full order history,
-- but the loyalty card page shows lifetime totals. This function returns only
-- aggregate counts, and is callable by the service role (Edge Functions) only.

create or replace function customer_loyalty_stats(p_business uuid, p_customer uuid)
returns table (
  stamps_lifetime integer,
  rewards_earned integer,
  rewards_used integer,
  total_spent_paise bigint
)
language sql stable security definer set search_path = public as $$
  select
    coalesce((select a.stamps_lifetime from loyalty_accounts a
               where a.business_id = p_business and a.customer_id = p_customer), 0),
    coalesce((select count(*)::integer from loyalty_rewards r
               where r.business_id = p_business and r.customer_id = p_customer), 0),
    coalesce((select count(*)::integer from loyalty_rewards r
               where r.business_id = p_business and r.customer_id = p_customer
                 and r.status = 'redeemed'), 0),
    coalesce((select sum(o.total_paise)::bigint from orders o
               where o.business_id = p_business and o.customer_id = p_customer
                 and o.status in ('paid', 'preparing', 'ready', 'collected')), 0)
$$;

revoke all on function customer_loyalty_stats(uuid, uuid) from public;
grant execute on function customer_loyalty_stats(uuid, uuid) to service_role;

notify pgrst, 'reload schema';

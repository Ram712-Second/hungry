-- 013_order_helpers — Vault reader and the atomic order-creation step
-- Source: backend spec §16 (secrets in Vault), §15.2 step 7 (create in one transaction)
--
-- Two things the Edge Functions need that supabase-js cannot do on its own:
--   1. read a decrypted Vault secret by id (the vault schema is not exposed to
--      the Data API, so a security-definer reader is the safe way in);
--   2. insert the order and its items and reserve the reward as a single
--      transaction, so a used reward can never be spent twice.

-- ---------------------------------------------------------------- Vault reader
-- business_secrets stores only the Vault ids; this returns the plaintext for
-- the service role inside Edge Functions and for nobody else.
create or replace function get_vault_secret(p_id uuid) returns text
language sql stable security definer set search_path = public, vault as $$
  select decrypted_secret from vault.decrypted_secrets where id = p_id
$$;

revoke all on function get_vault_secret(uuid) from public;
grant execute on function get_vault_secret(uuid) to service_role;

-- ---------------------------------------------------------------- atomic order creation
-- Creates the pending order, its snapshot items and the reward reservation in
-- one transaction. p_items is a jsonb array of
--   { item_id, name, unit_price, quantity, is_free, counts }.
-- Raises reward_invalid (rolling everything back) when the reward was already
-- taken, so two orders can never spend the same reward.
create or replace function create_pending_order(
  p_business uuid,
  p_outlet uuid,
  p_customer uuid,
  p_subtotal integer,
  p_discount integer,
  p_total integer,
  p_reward uuid,
  p_items jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_order uuid;
  it jsonb;
begin
  insert into orders (business_id, outlet_id, customer_id,
                      subtotal_paise, discount_paise, total_paise, status)
  values (p_business, p_outlet, p_customer, p_subtotal, p_discount, p_total, 'pending_payment')
  returning id into v_order;

  for it in select * from jsonb_array_elements(p_items) loop
    insert into order_items (order_id, business_id, item_id, name_snapshot,
                             unit_price_paise, quantity, is_free_reward, counts_for_loyalty)
    values (v_order, p_business, (it ->> 'item_id')::uuid, it ->> 'name',
            (it ->> 'unit_price')::integer, (it ->> 'quantity')::integer,
            (it ->> 'is_free')::boolean, (it ->> 'counts')::boolean);
  end loop;

  if p_reward is not null then
    update loyalty_rewards
       set status = 'reserved', reserved_order_id = v_order
     where id = p_reward and status = 'available';
    if not found then
      raise exception 'reward_invalid';
    end if;
    update orders set reward_id = p_reward where id = v_order;
  end if;

  return v_order;
end $$;

revoke all on function create_pending_order(uuid, uuid, uuid, integer, integer, integer, uuid, jsonb) from public;
grant execute on function create_pending_order(uuid, uuid, uuid, integer, integer, integer, uuid, jsonb) to service_role;

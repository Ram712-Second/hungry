-- 001_types_and_helpers — enums and shared helpers
-- Source: backend spec §12.1
-- NOTE: AI-generated SQL from the spec; validate on a test project before real data.

create type user_role as enum ('superadmin','owner','staff');
create type business_status as enum ('pending','active','suspended');
create type order_status as enum ('pending_payment','paid','preparing','ready','collected','cancelled','refunded');
create type payment_status as enum ('created','captured','failed','refunded');
create type reward_status as enum ('available','reserved','redeemed','expired');
create type reward_scope as enum ('any_loyalty_item','cheapest_only','selected_items');
create type subscription_status as enum ('trial','active','overdue','cancelled');

create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

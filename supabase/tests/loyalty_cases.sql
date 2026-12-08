-- Loyalty behaviour tests — backend spec §21 cases 9 to 13
--
-- Run the whole file in Supabase Dashboard -> SQL Editor, then read the last
-- SELECT (all rows should show pass = true).
--
-- Why it looks like this: the SQL Editor runs every statement in its own
-- transaction, so a TEMP table or a begin/rollback pair does not survive
-- between statements. So this uses a permanent results table and deletes its
-- own test rows both before and after, which also makes it safe to re-run.

create table if not exists public.loyalty_test_results (
  seq int, check_name text, got text, expected text, ran_at timestamptz default now()
);
alter table public.loyalty_test_results enable row level security;
revoke all on public.loyalty_test_results from anon, authenticated;
delete from public.loyalty_test_results;

do $$
declare
  b uuid := '11111111-1111-1111-1111-111111111111';
  o uuid := '22222222-2222-2222-2222-222222222222';
  itm uuid;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  test_phones text[] := array['9000000011','9000000012','9000000013','9000000014','9000000015'];
  c uuid; ord uuid; rid uuid;
  st int; n1 int; n2 int; tok int; res text;
begin
  -- remove any leftovers from an earlier run (orders first: FK is not cascading)
  delete from orders where business_id = b
    and customer_id in (select id from customers where business_id = b and phone = any(test_phones));
  delete from customers where business_id = b and phone = any(test_phones);

  select id into itm from menu_items
   where business_id = b and counts_for_loyalty order by name limit 1;

  -- ================= Case 9: only 2 shawarmas per day count =================
  insert into customers (business_id, phone) values (b, '9000000011') returning id into c;

  insert into orders (business_id, outlet_id, customer_id, order_date, status,
                      subtotal_paise, discount_paise, total_paise)
  values (b, o, c, today, 'paid', 48000, 0, 48000) returning id into ord;
  insert into order_items (order_id, business_id, item_id, name_snapshot,
                           unit_price_paise, quantity, counts_for_loyalty)
  values (ord, b, itm, 'Shawarma', 12000, 4, true);
  perform process_loyalty(ord);

  select stamps_current into st from loyalty_accounts where business_id = b and customer_id = c;
  insert into public.loyalty_test_results values (1, 'Case 9: 4 shawarmas in one day -> 2 stamps', st::text, '2');

  select stamps_added into n1 from loyalty_daily_log
   where business_id = b and customer_id = c and log_date = today;
  insert into public.loyalty_test_results values (2, 'Case 9: daily log capped at 2', n1::text, '2');

  insert into orders (business_id, outlet_id, customer_id, order_date, status,
                      subtotal_paise, discount_paise, total_paise)
  values (b, o, c, today, 'paid', 12000, 0, 12000) returning id into ord;
  insert into order_items (order_id, business_id, item_id, name_snapshot,
                           unit_price_paise, quantity, counts_for_loyalty)
  values (ord, b, itm, 'Shawarma', 12000, 1, true);
  perform process_loyalty(ord);
  select stamps_current into st from loyalty_accounts where business_id = b and customer_id = c;
  insert into public.loyalty_test_results values (3, 'Case 9: second order same day adds 0', st::text, '2');

  -- ================= Case 10: reward earned at target =================
  insert into customers (business_id, phone) values (b, '9000000012') returning id into c;
  insert into loyalty_accounts (business_id, customer_id, stamps_current, stamps_lifetime)
  values (b, c, 5, 5);

  insert into orders (business_id, outlet_id, customer_id, order_date, status,
                      subtotal_paise, discount_paise, total_paise)
  values (b, o, c, today, 'paid', 24000, 0, 24000) returning id into ord;
  insert into order_items (order_id, business_id, item_id, name_snapshot,
                           unit_price_paise, quantity, counts_for_loyalty)
  values (ord, b, itm, 'Shawarma', 12000, 2, true);
  perform process_loyalty(ord);

  select stamps_current into st from loyalty_accounts where business_id = b and customer_id = c;
  insert into public.loyalty_test_results values (4, 'Case 10: 5 + 2 wraps to 0 stamps', st::text, '0');

  select count(*) into n1 from loyalty_rewards where business_id = b and customer_id = c;
  insert into public.loyalty_test_results values (5, 'Case 10: one reward created', n1::text, '1');

  -- ================= Case 11: free reward — no stamp, becomes redeemed =================
  insert into customers (business_id, phone) values (b, '9000000013') returning id into c;
  insert into loyalty_rewards (business_id, customer_id, status, expires_at)
  values (b, c, 'available', now() + interval '30 days') returning id into rid;

  -- order that only contains the free item, so the total is 0
  insert into orders (business_id, outlet_id, customer_id, order_date, status,
                      subtotal_paise, discount_paise, total_paise, reward_id)
  values (b, o, c, today, 'pending_payment', 12000, 12000, 0, rid) returning id into ord;
  insert into order_items (order_id, business_id, item_id, name_snapshot,
                           unit_price_paise, quantity, counts_for_loyalty, is_free_reward)
  values (ord, b, itm, 'Shawarma (free)', 0, 1, true, true);

  update loyalty_rewards set status = 'reserved', reserved_order_id = ord
   where id = rid and status = 'available';
  get diagnostics n1 = row_count;
  insert into public.loyalty_test_results values (6, 'Case 11: reward reserved once', n1::text, '1');

  perform mark_order_paid_free(ord);

  select status into res from loyalty_rewards where id = rid;
  insert into public.loyalty_test_results values (7, 'Case 11: reward redeemed after payment', res, 'redeemed');

  select token_number into tok from orders where id = ord;
  insert into public.loyalty_test_results values (8, 'Case 11: token assigned', (tok is not null)::text, 'true');

  select count(*) into n1 from loyalty_accounts
   where business_id = b and customer_id = c and stamps_current > 0;
  insert into public.loyalty_test_results values (9, 'Case 11: free shawarma adds no stamp', n1::text, '0');

  -- ================= Case 12: a reward cannot be used twice =================
  insert into customers (business_id, phone) values (b, '9000000014') returning id into c;
  insert into loyalty_rewards (business_id, customer_id, status, expires_at)
  values (b, c, 'available', now() + interval '30 days') returning id into rid;

  update loyalty_rewards set status = 'reserved', reserved_order_id = gen_random_uuid()
   where id = rid and status = 'available';
  get diagnostics n1 = row_count;
  update loyalty_rewards set status = 'reserved', reserved_order_id = gen_random_uuid()
   where id = rid and status = 'available';
  get diagnostics n2 = row_count;
  insert into public.loyalty_test_results values (10, 'Case 12: first reservation succeeds', n1::text, '1');
  insert into public.loyalty_test_results values (11, 'Case 12: second reservation blocked', n2::text, '0');

  -- ================= Case 13: unpaid order times out, reward freed =================
  insert into customers (business_id, phone) values (b, '9000000015') returning id into c;
  insert into loyalty_rewards (business_id, customer_id, status, expires_at)
  values (b, c, 'available', now() + interval '30 days') returning id into rid;

  insert into orders (business_id, outlet_id, customer_id, order_date, status,
                      subtotal_paise, discount_paise, total_paise, reward_id, created_at)
  values (b, o, c, today, 'pending_payment', 12000, 12000, 0, rid, now() - interval '20 minutes')
  returning id into ord;
  update loyalty_rewards set status = 'reserved', reserved_order_id = ord where id = rid;

  perform cancel_stale_orders();

  select status into res from orders where id = ord;
  insert into public.loyalty_test_results values (12, 'Case 13: stale order cancelled', res, 'cancelled');

  select status into res from loyalty_rewards where id = rid;
  insert into public.loyalty_test_results values (13, 'Case 13: reserved reward freed', res, 'available');

  -- clean up the test rows so nothing is left behind (orders first, then customers)
  delete from orders where business_id = b
    and customer_id in (select id from customers where business_id = b and phone = any(test_phones));
  delete from customers where business_id = b and phone = any(test_phones);
end $$;

select seq, check_name, got, expected, (got = expected) as pass
from public.loyalty_test_results
order by seq;

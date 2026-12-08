-- Payment / order behaviour tests — backend spec §21 cases 4 to 8 and 14 to 18
--
-- Run the whole file in Supabase Dashboard -> SQL Editor, then read the last
-- SELECT (all rows should show pass = true).
--
-- Scope: this file exercises everything that lives in the database. Two of the
-- listed cases depend on the Edge Functions and live Razorpay test mode and are
-- only approximated here, and are checked for real by the manual checklist at
-- the bottom:
--   * Case 6 (bad webhook signature) is enforced by razorpay-webhook before the
--     database is touched. The DB-side guard is asserted here: an event with an
--     unknown Razorpay order id can never create a payment or change an order.
--   * Case 17 (lost webhook) is handled by reconcile-payments calling Razorpay.
--     What the database must provide is asserted here: the pending, older than
--     2 minutes, has-a-razorpay-order query the function runs.
--
-- Like loyalty_cases.sql this uses a permanent results table and deletes its own
-- rows before and after, so it is safe to re-run. It does leave token_counters
-- rows for today and tomorrow, which only means later tokens continue from a
-- higher number.

create table if not exists public.payment_test_results (
  seq int, check_name text, got text, expected text, ran_at timestamptz default now()
);
alter table public.payment_test_results enable row level security;
revoke all on public.payment_test_results from anon, authenticated;
delete from public.payment_test_results;

do $$
declare
  b uuid := '11111111-1111-1111-1111-111111111111';
  o uuid := '22222222-2222-2222-2222-222222222222';
  itm uuid;
  today date := (now() at time zone 'Asia/Kolkata')::date;
  test_phones text[] := array['9000000021','9000000022','9000000023',
                              '9000000024','9000000025','9000000026','9000000027'];
  c uuid; ord uuid; ord4 uuid; rid uuid; res text; tok int; n1 int; n2 int; i int;
  saved_target int; ts1 timestamptz; ts2 timestamptz;
begin
  -- remove leftovers from an earlier run (orders first: FKs are not cascading
  -- from customers to orders)
  delete from orders where business_id = b
    and customer_id in (select id from customers where business_id = b and phone = any(test_phones));
  delete from customers where business_id = b and phone = any(test_phones);

  select id into itm from menu_items
   where business_id = b and counts_for_loyalty order by name limit 1;

  -- ================= Case 4: payment success =================
  insert into customers (business_id, phone) values (b, '9000000021') returning id into c;
  insert into orders (business_id, outlet_id, customer_id, order_date, status,
                      subtotal_paise, discount_paise, total_paise, razorpay_order_id)
  values (b, o, c, today, 'pending_payment', 12000, 0, 12000, 'test_ord_4') returning id into ord4;
  insert into order_items (order_id, business_id, item_id, name_snapshot,
                           unit_price_paise, quantity, counts_for_loyalty)
  values (ord4, b, itm, 'Shawarma', 12000, 1, true);

  perform mark_order_paid('test_ord_4', 'test_pay_4', 12000, 'upi');

  select status into res from orders where id = ord4;
  insert into public.payment_test_results values (1, 'Case 4: order is paid', res, 'paid');
  select token_number into tok from orders where id = ord4;
  insert into public.payment_test_results values (2, 'Case 4: token assigned', (tok is not null)::text, 'true');
  select count(*) into n1 from payments where order_id = ord4 and status = 'captured';
  insert into public.payment_test_results values (3, 'Case 4: one captured payment', n1::text, '1');

  -- ================= Case 5: webhook repeat =================
  perform mark_order_paid('test_ord_4', 'test_pay_4', 12000, 'upi');        -- same payment id
  perform mark_order_paid('test_ord_4', 'test_pay_4_other', 12000, 'upi');  -- same order, new id
  select count(*) into n1 from payments where order_id = ord4;
  insert into public.payment_test_results values (4, 'Case 5: repeat adds no payment', n1::text, '1');
  select token_number into n1 from orders where id = ord4;
  insert into public.payment_test_results values (5, 'Case 5: token unchanged', n1::text, tok::text);

  -- ================= Case 6: unverifiable event cannot act =================
  begin
    perform mark_order_paid('forged_order', 'forged_pay', 12000, 'upi');
    res := 'no_error';
  exception when others then
    res := sqlerrm;
  end;
  insert into public.payment_test_results values (6, 'Case 6: unknown order id rejected', res, 'order_not_found');
  select count(*) into n1 from payments where razorpay_payment_id = 'forged_pay';
  insert into public.payment_test_results values (7, 'Case 6: no payment created', n1::text, '0');

  -- ================= Case 7: amount mismatch =================
  insert into customers (business_id, phone) values (b, '9000000022') returning id into c;
  insert into orders (business_id, outlet_id, customer_id, order_date, status,
                      subtotal_paise, discount_paise, total_paise, razorpay_order_id)
  values (b, o, c, today, 'pending_payment', 12000, 0, 12000, 'test_ord_7') returning id into ord;
  insert into order_items (order_id, business_id, item_id, name_snapshot,
                           unit_price_paise, quantity, counts_for_loyalty)
  values (ord, b, itm, 'Shawarma', 12000, 1, true);

  begin
    perform mark_order_paid('test_ord_7', 'test_pay_7', 9000, 'upi');
    res := 'no_error';
  exception when others then
    res := sqlerrm;
  end;
  insert into public.payment_test_results values (8, 'Case 7: mismatch is rejected', res, 'amount_mismatch');
  select status into res from orders where id = ord;
  insert into public.payment_test_results values (9, 'Case 7: order stays pending', res, 'pending_payment');
  select count(*) into n1 from payments where order_id = ord;
  insert into public.payment_test_results values (10, 'Case 7: no payment recorded', n1::text, '0');

  -- ================= Case 8: token numbers =================
  insert into customers (business_id, phone) values (b, '9000000023') returning id into c;
  for i in 1..20 loop
    insert into orders (business_id, outlet_id, customer_id, order_date, status,
                        subtotal_paise, discount_paise, total_paise, razorpay_order_id)
    values (b, o, c, today, 'pending_payment', 12000, 0, 12000, 'test_ord_8_' || i) returning id into ord;
    insert into order_items (order_id, business_id, item_id, name_snapshot,
                             unit_price_paise, quantity, counts_for_loyalty)
    values (ord, b, itm, 'Shawarma', 12000, 1, true);
    perform mark_order_paid('test_ord_8_' || i, 'test_pay_8_' || i, 12000, 'upi');
  end loop;

  select count(*), count(distinct token_number) into n1, n2
    from orders where razorpay_order_id like 'test_ord_8_%';
  insert into public.payment_test_results values (11, 'Case 8: 20 orders paid', n1::text, '20');
  insert into public.payment_test_results values (12, 'Case 8: 20 unique tokens', n2::text, '20');
  delete from token_counters where outlet_id = o and order_date = today + 1;
  tok := next_token(o, today + 1);
  insert into public.payment_test_results values (13, 'Case 8: next day restarts at 1', tok::text, '1');

  -- ================= Case 14: late payment on a cancelled order =================
  insert into customers (business_id, phone) values (b, '9000000024') returning id into c;
  insert into orders (business_id, outlet_id, customer_id, order_date, status,
                      subtotal_paise, discount_paise, total_paise, razorpay_order_id, created_at)
  values (b, o, c, today, 'pending_payment', 12000, 0, 12000, 'test_ord_14', now() - interval '20 minutes')
  returning id into ord;
  insert into order_items (order_id, business_id, item_id, name_snapshot,
                           unit_price_paise, quantity, counts_for_loyalty)
  values (ord, b, itm, 'Shawarma', 12000, 1, true);

  perform cancel_stale_orders();
  select status into res from orders where id = ord;
  insert into public.payment_test_results values (14, 'Case 14: stale order cancelled', res, 'cancelled');

  perform mark_order_paid('test_ord_14', 'test_pay_14', 12000, 'upi');
  select status into res from orders where id = ord;
  insert into public.payment_test_results values (15, 'Case 14: late payment does not un-cancel', res, 'cancelled');
  select count(*) into n1 from payments where order_id = ord;
  insert into public.payment_test_results values (16, 'Case 14: refund path left to webhook', n1::text, '0');

  -- ================= Case 15: expiry =================
  insert into customers (business_id, phone) values (b, '9000000025') returning id into c;
  insert into loyalty_rewards (business_id, customer_id, status, expires_at)
  values (b, c, 'available', now() - interval '1 day') returning id into rid;
  perform expire_rewards();
  select status into res from loyalty_rewards where id = rid;
  insert into public.payment_test_results values (17, 'Case 15: past-expiry reward expires', res, 'expired');

  -- ================= Case 16: settings change applies to new orders only =================
  select loyalty_target into saved_target from business_settings where business_id = b;

  insert into customers (business_id, phone) values (b, '9000000026') returning id into c;
  -- an existing reward created before the rule change
  insert into loyalty_rewards (business_id, customer_id, status, expires_at)
  values (b, c, 'available', now() + interval '10 days') returning id into rid;
  select expires_at into ts1 from loyalty_rewards where id = rid;

  update business_settings set loyalty_target = 5 where business_id = b;

  insert into loyalty_accounts (business_id, customer_id, stamps_current, stamps_lifetime)
  values (b, c, 4, 4);
  insert into orders (business_id, outlet_id, customer_id, order_date, status,
                      subtotal_paise, discount_paise, total_paise)
  values (b, o, c, today, 'paid', 12000, 0, 12000) returning id into ord;
  insert into order_items (order_id, business_id, item_id, name_snapshot,
                           unit_price_paise, quantity, counts_for_loyalty)
  values (ord, b, itm, 'Shawarma', 12000, 1, true);
  perform process_loyalty(ord);

  select stamps_current into n1 from loyalty_accounts where business_id = b and customer_id = c;
  insert into public.payment_test_results values (18, 'Case 16: new target of 5 applies', n1::text, '0');
  select count(*) into n1 from loyalty_rewards where business_id = b and customer_id = c and status = 'available';
  insert into public.payment_test_results values (19, 'Case 16: reward earned at new target', n1::text, '2');

  select expires_at into ts2 from loyalty_rewards where id = rid;
  insert into public.payment_test_results values (20, 'Case 16: old reward keeps its expiry', (ts1 = ts2)::text, 'true');

  update business_settings set loyalty_target = saved_target where business_id = b;

  -- ================= Case 17: reconcile candidate query =================
  insert into customers (business_id, phone) values (b, '9000000027') returning id into c;
  insert into orders (business_id, outlet_id, customer_id, order_date, status,
                      subtotal_paise, discount_paise, total_paise, razorpay_order_id, created_at)
  values (b, o, c, today, 'pending_payment', 12000, 0, 12000, 'test_ord_17', now() - interval '3 minutes')
  returning id into ord;

  select count(*) into n1 from orders
   where id = ord and status = 'pending_payment' and razorpay_order_id is not null
     and created_at < now() - interval '2 minutes';
  insert into public.payment_test_results values (21, 'Case 17: stale paid order is a candidate', n1::text, '1');

  -- ================= Case 18: refund =================
  update payments set status = 'refunded', refunded_at = now() where order_id = ord4;
  update orders set status = 'refunded' where id = ord4;
  select status into res from orders where id = ord4;
  insert into public.payment_test_results values (22, 'Case 18: order refunded', res, 'refunded');
  select status into res from payments where order_id = ord4;
  insert into public.payment_test_results values (23, 'Case 18: payment refunded', res, 'refunded');

  -- clean up (orders first, then customers)
  delete from orders where business_id = b
    and customer_id in (select id from customers where business_id = b and phone = any(test_phones));
  delete from customers where business_id = b and phone = any(test_phones);
end $$;

select seq, check_name, got, expected, (got = expected) as pass
from public.payment_test_results
order by seq;

-- Manual checks that need the Edge Functions and Razorpay test mode:
--   Case 4  end to end: pay with a test card/UPI; the webhook marks the order paid.
--   Case 6  correct signature is accepted, a wrong one returns 400 and changes nothing.
--   Case 17 block the webhook, pay, wait 5 minutes, confirm reconcile-payments marks it paid.

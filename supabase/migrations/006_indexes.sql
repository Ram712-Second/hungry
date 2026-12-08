-- 006_indexes — supporting indexes for the hot query paths
-- Source: backend spec §12.6

create index idx_orders_business_created on orders (business_id, created_at desc);
create index idx_orders_kitchen on orders (outlet_id, created_at)
  where status in ('paid','preparing','ready');
create index idx_orders_customer on orders (customer_id, created_at desc);
create index idx_orders_stale on orders (created_at) where status = 'pending_payment';
create index idx_order_items_order on order_items (order_id);
create index idx_payments_order on payments (order_id);
create index idx_rewards_customer on loyalty_rewards (customer_id, status);
create index idx_rewards_expiry on loyalty_rewards (expires_at) where status = 'available';
create index idx_availability_day on daily_availability (outlet_id, date);
create index idx_items_business on menu_items (business_id, is_active);
create index idx_audit_business on audit_logs (business_id, created_at desc);
create index idx_history_business on settings_history (business_id, changed_at desc);

-- 004_orders_tables — customers, token counters, orders, order items, payments, webhooks, otp
-- Source: backend spec §12.4

create table customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  name text,
  created_at timestamptz not null default now(),
  last_order_at timestamptz,
  unique (business_id, phone)
);

create table token_counters (
  outlet_id uuid not null references outlets(id) on delete cascade,
  order_date date not null,
  last_token integer not null default 0,
  primary key (outlet_id, order_date)
);

create table orders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  outlet_id uuid not null references outlets(id),
  customer_id uuid not null references customers(id),
  order_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  token_number integer,                       -- assigned only when paid
  status order_status not null default 'pending_payment',
  subtotal_paise integer not null check (subtotal_paise >= 0),
  discount_paise integer not null default 0 check (discount_paise >= 0),
  total_paise integer not null check (total_paise >= 0),
  razorpay_order_id text unique,
  reward_id uuid,                              -- reward reserved for this order
  loyalty_processed_at timestamptz,            -- makes loyalty run only once
  notes text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  ready_at timestamptz,
  collected_at timestamptz,
  cancelled_at timestamptz,
  unique (outlet_id, order_date, token_number),
  check (total_paise = subtotal_paise - discount_paise)
);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  item_id uuid references menu_items(id) on delete set null,
  name_snapshot text not null,
  unit_price_paise integer not null check (unit_price_paise >= 0),
  quantity integer not null check (quantity > 0 and quantity <= 20),
  is_free_reward boolean not null default false,
  counts_for_loyalty boolean not null default false
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  razorpay_order_id text,
  razorpay_payment_id text unique,
  amount_paise integer not null check (amount_paise >= 0),
  status payment_status not null default 'created',
  method text,
  failure_reason text,
  created_at timestamptz not null default now(),
  captured_at timestamptz,
  refunded_at timestamptz
);

create table webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_id text not null unique,               -- from Razorpay; blocks repeats
  event_type text not null,
  business_id uuid,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

create table otp_codes (                        -- only used when require_otp_on_redeem is on
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  phone text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

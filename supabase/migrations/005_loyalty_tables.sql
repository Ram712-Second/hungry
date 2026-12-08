-- 005_loyalty_tables — loyalty accounts, daily log, rewards
-- Source: backend spec §12.5

create table loyalty_accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  stamps_current integer not null default 0 check (stamps_current >= 0),
  stamps_lifetime integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (business_id, customer_id)
);

create table loyalty_daily_log (
  business_id uuid not null references businesses(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  log_date date not null,
  stamps_added integer not null default 0,
  primary key (business_id, customer_id, log_date)
);

create table loyalty_rewards (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  source_order_id uuid references orders(id) on delete set null,
  earned_at timestamptz not null default now(),
  expires_at timestamptz,                        -- null means never expires
  status reward_status not null default 'available',
  reserved_order_id uuid,
  redeemed_at timestamptz
);

alter table orders add constraint orders_reward_fk
  foreign key (reward_id) references loyalty_rewards(id);

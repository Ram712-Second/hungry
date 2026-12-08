-- 002_platform_tables — plans, businesses, settings, secrets, subscriptions, profiles, audit
-- Source: backend spec §12.2

create table plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  price_paise_monthly integer not null default 0 check (price_paise_monthly >= 0),
  max_outlets integer not null default 1 check (max_outlets >= 1),
  features jsonb not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  logo_url text,
  brand_color text not null default '#F26B1D' check (brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  status business_status not null default 'pending',
  plan_id uuid references plans(id),
  owner_email text,
  phone text,
  gstin text,
  fssai_number text,
  feature_flags jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_businesses_updated before update on businesses
  for each row execute function set_updated_at();

create table business_settings (
  business_id uuid primary key references businesses(id) on delete cascade,
  loyalty_enabled boolean not null default true,
  loyalty_target integer not null default 7 check (loyalty_target between 2 and 50),
  loyalty_daily_cap integer not null default 2 check (loyalty_daily_cap between 1 and 10),
  loyalty_reward_expiry_days integer default 60 check (loyalty_reward_expiry_days is null or loyalty_reward_expiry_days between 1 and 365),
  loyalty_reward_scope reward_scope not null default 'any_loyalty_item',
  free_items_earn_stamps boolean not null default false,
  require_otp_on_redeem boolean not null default false,
  pending_order_timeout_minutes integer not null default 15 check (pending_order_timeout_minutes between 5 and 60),
  accepts_orders boolean not null default true,
  order_hours jsonb not null default '{}',
  pickup_note text,
  welcome_message text,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create trigger trg_settings_updated before update on business_settings
  for each row execute function set_updated_at();

create table settings_history (
  id bigint generated always as identity primary key,
  business_id uuid not null references businesses(id) on delete cascade,
  changed_by uuid,
  setting_key text not null,
  old_value text,
  new_value text,
  changed_at timestamptz not null default now()
);

-- Razorpay secrets are stored in Supabase Vault; only the Vault ids live here.
create table business_secrets (
  business_id uuid primary key references businesses(id) on delete cascade,
  razorpay_key_id text,
  razorpay_key_secret_vault_id uuid,
  razorpay_webhook_secret_vault_id uuid,
  updated_at timestamptz not null default now()
);

create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  plan_id uuid not null references plans(id),
  status subscription_status not null default 'trial',
  trial_ends_at timestamptz,
  current_period_end timestamptz,
  last_paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  business_id uuid references businesses(id) on delete cascade,
  role user_role not null,
  full_name text,
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((role = 'superadmin' and business_id is null)
      or (role <> 'superadmin' and business_id is not null))
);

create table audit_logs (
  id bigint generated always as identity primary key,
  business_id uuid references businesses(id) on delete set null,
  actor_id uuid,
  action text not null,
  details jsonb,
  created_at timestamptz not null default now()
);

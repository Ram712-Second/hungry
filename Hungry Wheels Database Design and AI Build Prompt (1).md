# Hungry Wheels: Database Design and AI Build Prompt

Version 1.1. Follows the Product Documentation v1.0.

## 1. Confirmed Business Rules

- Loyalty: 7 shawarmas earn 1 free shawarma. Only 2 shawarmas per customer per day count toward the card (day = midnight to midnight India time). So at least 4 separate visits are needed.
- Free reward can be any shawarma on the menu.
- A free reward expires 60 days after it is earned (assumption: the 60 days applies to the reward, not to stamp progress; change if you meant otherwise).
- Free shawarmas do not earn stamps (assumption).
- Gateway: Razorpay. Pickup: counter only, with a token number.
- Customers have no login; identified by phone number per business.
- Optional later: OTP check only when redeeming a free reward.

## 2. Design Principles

- Every tenant table has business\_id, protected by Row Level Security (RLS).
- Customers never access the database directly. All customer actions go through Next.js server routes using the service role key. No public (anon) policies on tenant tables.
- Money is stored as integer paise, never decimals.
- All dates for tokens and loyalty use the Asia/Kolkata time zone.
- Prices are always calculated on the server from the database, never trusted from the browser.
- Payment secrets are stored encrypted and read only on the server.

## 3. Tables

### Platform

| Table | Key columns | Notes |
| --- | --- | --- |
| plans | id, name, price\_paise\_monthly, max\_outlets, features (jsonb) | Free, Basic, Pro |
| businesses | id, name, slug (unique), logo\_url, brand\_color, status (pending, active, suspended), plan\_id, loyalty\_enabled, loyalty\_target (7), loyalty\_daily\_cap (2), loyalty\_reward\_expiry\_days (60), created\_at | Loyalty rule is per business |
| business\_secrets | business\_id (pk), razorpay\_key\_id, razorpay\_key\_secret\_encrypted, webhook\_secret\_encrypted | Server only; no client policy |
| subscriptions | id, business\_id, plan\_id, status, current\_period\_end | Our billing to clients |
| profiles | id (= auth user id), business\_id (null for superadmin), role (superadmin, owner, staff), name | Staff and owner logins |
| audit\_logs | id, business\_id, actor\_id, action, details (jsonb), created\_at | Superadmin visibility |

### Menu

| Table | Key columns | Notes |
| --- | --- | --- |
| outlets | id, business\_id, name, slug, address, is\_open | One QR per outlet, URL /m/slug |
| categories | id, business\_id, name, sort\_order | Shawarma, Loaded fries, Drinks |
| menu\_items | id, business\_id, category\_id, name, description, price\_paise, image\_url, counts\_for\_loyalty (bool), is\_active | counts\_for\_loyalty true for shawarmas |
| daily\_availability | id, outlet\_id, item\_id, date, is\_available, is\_sold\_out | Unique on outlet, item, date. Owner sets each morning |

### Orders and payments

| Table | Key columns | Notes |
| --- | --- | --- |
| customers | id, business\_id, phone, name, created\_at | Unique on business\_id, phone |
| token\_counters | outlet\_id, order\_date, last\_token | Atomic increment gives token numbers; resets daily |
| orders | id, business\_id, outlet\_id, customer\_id, order\_date, token\_number, status (pending\_payment, paid, preparing, ready, collected, cancelled, refunded), subtotal\_paise, discount\_paise, total\_paise, razorpay\_order\_id, created\_at, paid\_at | Unique on outlet, order\_date, token\_number. Token assigned when paid |
| order\_items | id, order\_id, item\_id, name\_snapshot, unit\_price\_paise, quantity, is\_free\_reward, counts\_for\_loyalty | Snapshot keeps history if prices change |
| payments | id, order\_id, business\_id, razorpay\_payment\_id (unique), amount\_paise, status, method, created\_at | One row per payment attempt |
| webhook\_events | id, event\_id (unique), payload (jsonb), processed\_at | Makes webhooks safe to repeat |

### Loyalty

| Table | Key columns | Notes |
| --- | --- | --- |
| loyalty\_accounts | id, business\_id, customer\_id, stamps\_current, stamps\_lifetime | Unique on business\_id, customer\_id |
| loyalty\_daily\_log | business\_id, customer\_id, date, stamps\_added | Primary key on all three; enforces 2 per day |
| loyalty\_rewards | id, business\_id, customer\_id, earned\_at, expires\_at, status (available, reserved, redeemed, expired), reserved\_order\_id, redeemed\_at | expires\_at = earned\_at plus 60 days |

## 4. Loyalty Logic (runs once when a payment is confirmed)

1. Count shawarmas in the order where counts\_for\_loyalty is true and is\_free\_reward is false. Call it q.
2. Read today's stamps\_added from loyalty\_daily\_log for this customer. Allowed = min(q, 2 minus stamps\_added).
3. If allowed is above 0: add it to stamps\_current and to today's log row.
4. While stamps\_current is 7 or more: subtract 7 and create a reward with expires\_at = now plus 60 days.
5. Run all steps in one database transaction, keyed by the order id, so a repeated webhook cannot add stamps twice.

### Redeeming a reward

1. At checkout, if the customer has an available reward (not expired), offer it for one shawarma.
2. On order creation, mark the reward reserved and the chosen shawarma line free (discount equals its price).
3. On payment success, mark the reward redeemed.
4. If the order is cancelled or unpaid after 15 minutes, set the reward back to available.
5. A nightly job marks rewards past expires\_at as expired.

## 5. Order and Payment Flow

1. Customer submits cart and phone number to a server route.
2. Server rebuilds prices from the database, checks items are available today, creates the order as pending\_payment, and creates a Razorpay order.
3. Customer pays in Razorpay checkout.
4. Razorpay sends a webhook. The server verifies the signature, stores the event id (ignore if already seen), then marks the order paid, assigns the next token number, records the payment, and runs the loyalty logic.
5. Kitchen screen updates through Supabase Realtime. Staff set Preparing, Ready, Collected.
6. Customer's status page shows the token and live status.

## 6. Access Rules (RLS)

| Role | Can do |
| --- | --- |
| Superadmin | Read and manage everything |
| Owner | Full access to rows where business\_id equals their own |
| Staff | Read and update orders for their business; read menu |
| Customer (no login) | No direct database access; server routes only |

Use two helper functions: current\_business\_id() and is\_superadmin(), used by every policy. Test with two fake businesses to prove neither can see the other's data.

## 7. AI Build Prompt

Copy everything in the box below, then paste sections 3 and 4 of this document at the end where it says so.

```
You are a senior full-stack engineer. Build 'Hungry Wheels', a multi-tenant QR food-ordering platform for food trucks in India. The first tenant is my own shawarma and loaded fries truck; later the platform will be sold to other businesses, so multi-tenancy must be built in from day one.

STACK (free tiers only): Next.js (App Router, TypeScript), Tailwind CSS, Supabase (Postgres, Auth, Realtime, Row Level Security), Razorpay for payments, deployed on Vercel. Keep code portable (standard Postgres, no heavy lock-in).

ROLES: superadmin (platform owner), owner, staff (kitchen), and customer (no login, identified by phone number).

CUSTOMER FLOW: customer scans a QR code that opens /m/<outlet-slug> on a phone. They see today's available items, a loyalty banner and a stamp card. They add items to a cart, enter name and phone number, pay with Razorpay (UPI and cards), and receive a token number and live order status. Pickup is at the counter only. Pages must be light and fast for weak mobile networks.

LOYALTY RULES: 7 shawarmas earn 1 free shawarma. Only 2 shawarmas per customer per day count (day is midnight to midnight, Asia/Kolkata). The free reward can be any shawarma and expires 60 days after it is earned. Free shawarmas do not earn stamps. Customers can enter their phone number to see progress (for example 3 of 7), and the phone number is saved in the browser to auto-fill on later visits. Loyalty settings (target, daily cap, expiry) are stored per business, not hardcoded.

PAYMENT RULES: never trust the browser for price or payment status. Recalculate all prices on the server from the database. Create the Razorpay order on the server. Treat an order as paid only after a verified Razorpay webhook (check the signature). Webhook handling must be idempotent (store the event id and ignore repeats). Assign the token number only when payment is confirmed. Cancel unpaid orders after 15 minutes and release any reserved reward. Store each business's Razorpay keys encrypted and use them only on the server.

SECURITY: enable Row Level Security on every tenant table using business_id, with helper functions current_business_id() and is_superadmin(). Customers never query the database directly; all customer actions use server routes with the service role key. Add no public policies on tenant tables. Store money as integer paise. Never log or expose secrets or customer phone numbers unnecessarily.

APPS TO BUILD: (1) customer web app; (2) owner dashboard: manage items, set which items are available today and mark sold out, change prices, view orders and sales, edit loyalty settings; (3) kitchen screen: live paid orders with a sound alert and one-tap status buttons; (4) superadmin panel: add, approve and suspend businesses, assign plans, see platform-wide orders and revenue, audit logs.

BUILD IN PHASES and stop for my approval after each one:
Phase 1: project setup, database migrations, RLS, seed data for my truck as the first business (menu: chicken shawarma, loaded fries, drinks).
Phase 2: customer app with menu, cart, Razorpay payment, webhook, token and status page.
Phase 3: kitchen screen with realtime updates.
Phase 4: owner dashboard with daily availability.
Phase 5: loyalty system.
Phase 6: superadmin panel.
Phase 7: tests for webhook idempotency, loyalty daily cap, reward expiry and tenant isolation, then deployment steps.

For each phase give me the file list, the code, how to run and test it, and any setup steps (Supabase, Razorpay test mode, Vercel environment variables). Use Razorpay test mode until I say go live. Ask me before making any assumption that changes the rules above.

DATABASE DESIGN: (paste sections 3 and 4 of the design document here)
```

## 8. Before Going Live

- Complete Razorpay KYC and test with small real payments.
- Get FSSAI registration for the truck.
- Add a privacy policy page (phone numbers are collected).
- Print the QR code with the loyalty offer next to it.
- Move Supabase to the Pro plan when the first paying client joins.

## 9. Business-Editable Settings (added in v1.2)

The rules in section 1 are only the defaults for our own truck. Every major decision belongs to the business and can be changed by its owner from a Settings page. Nothing is hardcoded.

### New tables

| Table | Key columns | Notes |
| --- | --- | --- |
| business\_settings | business\_id (pk), loyalty\_enabled, loyalty\_target, loyalty\_daily\_cap, loyalty\_reward\_expiry\_days (null means never), loyalty\_reward\_scope (any\_loyalty\_item, cheapest\_only, selected\_items), free\_items\_earn\_stamps, pending\_order\_timeout\_minutes, accepts\_orders, require\_otp\_on\_redeem, order\_hours (jsonb), pickup\_note | Replaces the loyalty columns on businesses |
| settings\_history | id, business\_id, changed\_by, setting\_key, old\_value, new\_value, changed\_at | Every change is recorded |

### What the owner can change

- Loyalty: on or off, target (for example 7), daily cap (for example 2), reward expiry, which items count, which item can be free
- Ordering: open or closed, order hours, unpaid-order timeout, pickup instructions
- Menu: items, prices, categories, daily availability, which items count for loyalty
- Branding: name, logo, colors, welcome message
- Payments: enter or replace their own Razorpay keys (stored encrypted, never shown again)
- Staff: add, remove and set roles
- Optional OTP check when a customer redeems a reward

### Rules for changing settings

- Only owners can edit settings. Staff cannot. Superadmin can view and override.
- Changes apply from now on. Rewards already earned keep their original expiry date. Orders already placed are not changed.
- If the loyalty target is lowered below a customer's current stamps, the reward is issued on their next paid order.
- Values are validated: target 2 to 50, daily cap 1 to 10, expiry 1 to 365 days or never.
- The loyalty settings screen shows a confirmation explaining the effect on customers before saving.
- Every change is logged in settings\_history with who, when, old value and new value, and the owner can view this history.
- Superadmin feature flags per plan can switch individual settings on or off (for example, loyalty only on paid plans).
- The loyalty logic in section 4 must read all values from business\_settings, never from constants.

### Line to add to the AI prompt

Add this paragraph to the prompt in section 7, before the database design:

```
EDITABLE SETTINGS: every business rule (loyalty target, daily cap, reward expiry, which items count, which item can be free, ordering hours, unpaid-order timeout, branding, payment keys, OTP on redeem) must be stored in business_settings and editable by the business owner in a Settings page. Never hardcode these values. Changes apply only going forward, must be validated within safe ranges, must be logged in settings_history with old and new values, and can be restricted per plan by superadmin feature flags.
```

## 10. Part 2: Backend Specification (start here for the backend)

This part is the full backend specification for Roll & Load. Where it differs from the table lists in section 3 or the loyalty settings in section 9, this part is the final version. The SQL below was written by an AI and has not been run against a real database, so always run it first in a free test project and fix any errors before using real data.

### 10.1 Architecture

| Part | Technology | Job |
| --- | --- | --- |
| Frontend | React app on Vercel or Cloudflare Pages | Customer pages and dashboards |
| Database | Supabase Postgres | All data, rules, security and loyalty logic |
| Staff login | Supabase Auth | Owner, staff and superadmin only |
| Staff data access | supabase-js from the browser, protected by Row Level Security (RLS) | Menu, availability, order status, settings |
| Customer and payment actions | Supabase Edge Functions (server code) | Menu for customers, create order, loyalty lookup, Razorpay webhook |
| Payments | Razorpay | Collect money, confirm by webhook |
| Live kitchen updates | Supabase Realtime | New paid orders appear instantly |
| Scheduled jobs | pg\_cron | Cancel unpaid orders, expire rewards |
| Images | Supabase Storage | Logos and item photos |

Golden rules:

1. Customers never touch the database directly. They call Edge Functions only.
2. Prices, discounts, loyalty and payment status are decided on the server, never trusted from the browser.
3. An order is paid only after a verified Razorpay webhook.
4. Secrets (service role key, Razorpay secrets) exist only in Edge Function secrets or Vault, never in frontend code or Git.

## 11. Conventions and Setup

### 11.1 Conventions

- Money is stored as integer paise (Rs 120 is 12000).
- Timestamps are timestamptz (stored in UTC). Business days use India time: order\_date is calculated in Asia/Kolkata.
- Primary keys are uuid with gen\_random\_uuid(). Names are snake\_case.
- Every tenant table has business\_id (directly, even when it could be found through a parent) so RLS stays simple and fast.
- Deleting menu data is done by setting is\_active to false, so old orders keep their history.

### 11.2 One-time setup

1. Create a free Supabase project (choose the Mumbai region if offered).
2. In the dashboard, enable the extensions pg\_cron and pg\_net (Database, Extensions). Vault is available by default.
3. Install the Supabase CLI and run supabase init and supabase link in your project folder.
4. Put all SQL in migration files, one per step, in this order: 001\_types\_and\_helpers, 002\_platform\_tables, 003\_menu\_tables, 004\_orders\_tables, 005\_loyalty\_tables, 006\_indexes, 007\_rls, 008\_functions, 009\_cron, 010\_seed.
5. Create the three dummy staff users in Authentication (superadmin, owner, kitchen) for testing, then insert their profiles in the seed step.
6. Create a Storage bucket named assets (public read).

## 12. Database Schema (SQL)

### 12.1 Types and helpers (001\_types\_and\_helpers)

```sql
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
```

### 12.2 Platform tables (002\_platform\_tables)

```sql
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
```

### 12.3 Menu tables (003\_menu\_tables)

```sql
create table outlets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  address text,
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  unique (business_id, name)
);

create table menu_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses(id) on delete cascade,
  category_id uuid references categories(id) on delete set null,
  name text not null,
  description text,
  price_paise integer not null check (price_paise >= 0),
  image_url text,
  is_veg boolean not null default false,
  counts_for_loyalty boolean not null default false,  -- earns a stamp (shawarmas)
  reward_eligible boolean not null default false,     -- can be the free item when scope is selected_items
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger trg_items_updated before update on menu_items
  for each row execute function set_updated_at();

create table daily_availability (
  outlet_id uuid not null references outlets(id) on delete cascade,
  item_id uuid not null references menu_items(id) on delete cascade,
  business_id uuid not null references businesses(id) on delete cascade,
  date date not null,
  is_available boolean not null default true,
  is_sold_out boolean not null default false,
  primary key (outlet_id, item_id, date)
);
```

Rewards: when loyalty\_reward\_scope is any\_loyalty\_item, the free item can be any item with counts\_for\_loyalty. With selected\_items it must have reward\_eligible. With cheapest\_only it must be the cheapest available loyalty item.

### 12.4 Customers, orders and payments (004\_orders\_tables)

```sql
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
```

### 12.5 Loyalty tables (005\_loyalty\_tables)

```sql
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
```

### 12.6 Indexes (006\_indexes)

```sql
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
```

## 13. Security: Helper Functions and Row Level Security

### 13.1 Helper functions (put at the start of 007\_rls)

```sql
create or replace function current_business_id() returns uuid
language sql stable security definer set search_path = public as $$
  select business_id from profiles where id = auth.uid() and is_active
$$;

create or replace function current_app_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and is_active
$$;

create or replace function is_superadmin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(current_app_role() = 'superadmin', false)
$$;
```

### 13.2 Turn on RLS for every table

```sql
alter table plans enable row level security;
alter table businesses enable row level security;
alter table business_settings enable row level security;
alter table settings_history enable row level security;
alter table business_secrets enable row level security;
alter table subscriptions enable row level security;
alter table profiles enable row level security;
alter table audit_logs enable row level security;
alter table outlets enable row level security;
alter table categories enable row level security;
alter table menu_items enable row level security;
alter table daily_availability enable row level security;
alter table customers enable row level security;
alter table token_counters enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table payments enable row level security;
alter table webhook_events enable row level security;
alter table otp_codes enable row level security;
alter table loyalty_accounts enable row level security;
alter table loyalty_daily_log enable row level security;
alter table loyalty_rewards enable row level security;
```

A table with RLS on and no policy cannot be read or written by the browser at all. That is what we want for business\_secrets, token\_counters, webhook\_events and otp\_codes. Edge Functions use the service role key, which bypasses RLS.

### 13.3 Policy pattern

Example for menu\_items. Repeat the pattern for the other tables using the matrix in 13.4.

```sql
create policy menu_items_select on menu_items for select to authenticated
  using (business_id = current_business_id() or is_superadmin());

create policy menu_items_write on menu_items for all to authenticated
  using ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin())
  with check ((business_id = current_business_id() and current_app_role() = 'owner') or is_superadmin());
```

Example for orders (staff can read and update status; nobody inserts from the browser):

```sql
create policy orders_select on orders for select to authenticated
  using (business_id = current_business_id() or is_superadmin());
-- status changes go through the update_order_status function in section 14, not direct updates
```

### 13.4 Policy matrix

| Table | Owner | Staff | Superadmin | Everyone else |
| --- | --- | --- | --- | --- |
| plans | read | read | read, write | none |
| businesses | read and update own (not status, plan, flags) | read own | all | none |
| business\_settings | read, update | read | all | none |
| settings\_history | read | none | read | none (rows added by trigger) |
| business\_secrets | none | none | none | none (Edge Functions only) |
| subscriptions | read own | none | all | none |
| profiles | read own business, manage staff | read own row | all | none |
| audit\_logs | read own business | none | read | none (rows added by functions) |
| outlets, categories, menu\_items | all own | read | all | none |
| daily\_availability | all own | read, update is\_sold\_out | all | none |
| customers | read own business | none | read | none |
| loyalty\_accounts, loyalty\_daily\_log, loyalty\_rewards | read own business | none | read | none |
| orders, order\_items, payments | read own business | read own business | read | none (writes by functions only) |
| webhook\_events, otp\_codes, token\_counters | none | none | none | none |

### 13.5 Extra protections

- Trigger on businesses: if the user is not a superadmin, block changes to status, plan\_id and feature\_flags (compare old and new values and raise an exception).
- Trigger on business\_settings: after update, write one settings\_history row for each changed column, with old value, new value and auth.uid().
- Trigger on profiles: an owner can create staff only inside their own business and can never create an owner or superadmin.
- Storage policy: only owners can write files under the folder named with their business\_id in the assets bucket.
- Customers have no database role at all. They only reach data through the Edge Functions in section 15.

## 14. Database Functions and Scheduled Jobs (008\_functions, 009\_cron)

### 14.1 Token numbers

```sql
create or replace function next_token(p_outlet uuid, p_date date) returns integer
language plpgsql security definer set search_path = public as $$
declare t integer;
begin
  insert into token_counters (outlet_id, order_date, last_token)
  values (p_outlet, p_date, 1)
  on conflict (outlet_id, order_date)
  do update set last_token = token_counters.last_token + 1
  returning last_token into t;
  return t;
end $$;
```

The upsert is atomic, so two simultaneous payments can never get the same token. Tokens restart at 1 every day because the key includes the date.

### 14.2 Loyalty processing (runs once per paid order)

```sql
create or replace function process_loyalty(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders%rowtype;
  s business_settings%rowtype;
  q integer; logged integer; allowed integer; stamps integer;
  acc_id uuid; acc_stamps integer;
begin
  select * into o from orders where id = p_order_id for update;
  if o.loyalty_processed_at is not null then return; end if;
  select * into s from business_settings where business_id = o.business_id;
  update orders set loyalty_processed_at = now() where id = o.id;
  if not s.loyalty_enabled then return; end if;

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
```

### 14.3 Marking an order paid (called by the webhook only)

```sql
create or replace function mark_order_paid(
  p_razorpay_order_id text, p_payment_id text, p_amount integer, p_method text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare o orders%rowtype;
begin
  select * into o from orders where razorpay_order_id = p_razorpay_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status <> 'pending_payment' then return o.id; end if;   -- safe to repeat
  if p_amount <> o.total_paise then raise exception 'amount_mismatch'; end if;

  update orders
     set status = 'paid', paid_at = now(), token_number = next_token(o.outlet_id, o.order_date)
   where id = o.id;

  insert into payments (order_id, business_id, razorpay_order_id, razorpay_payment_id,
                        amount_paise, status, method, captured_at)
  values (o.id, o.business_id, p_razorpay_order_id, p_payment_id,
          p_amount, 'captured', p_method, now())
  on conflict (razorpay_payment_id) do nothing;

  if o.reward_id is not null then
    update loyalty_rewards set status = 'redeemed', redeemed_at = now() where id = o.reward_id;
  end if;

  perform process_loyalty(o.id);
  update customers set last_order_at = now() where id = o.customer_id;
  return o.id;
end $$;
```

If the order was already cancelled (customer paid after the timeout), this function leaves it alone. The webhook code must then refund the payment automatically (section 16).

### 14.4 Order status changes by staff

Create update\_order\_status(p\_order uuid, p\_new order\_status) as a security definer function that checks the caller belongs to the order's business and applies only these transitions:

| From | To | Allowed for |
| --- | --- | --- |
| paid | preparing | owner, staff |
| preparing | ready | owner, staff |
| ready | collected | owner, staff |
| paid, preparing | cancelled | owner only (then the refund-order function refunds) |

It sets ready\_at, collected\_at or cancelled\_at, and writes an audit\_logs row. Every other transition raises an error.

### 14.5 Cleanup functions and schedules

```sql
create or replace function cancel_stale_orders() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with stale as (
    update orders o set status = 'cancelled', cancelled_at = now()
      from business_settings s
     where s.business_id = o.business_id
       and o.status = 'pending_payment'
       and o.created_at < now() - make_interval(mins => s.pending_order_timeout_minutes)
    returning o.id, o.reward_id
  ), freed as (
    update loyalty_rewards r set status = 'available', reserved_order_id = null
      from stale where r.id = stale.reward_id and r.status = 'reserved'
    returning r.id
  )
  select count(*) into n from stale;
  return n;
end $$;

create or replace function expire_rewards() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update loyalty_rewards set status = 'expired'
   where status = 'available' and expires_at is not null and expires_at < now();
  get diagnostics n = row_count;
  return n;
end $$;

select cron.schedule('cancel-stale-orders', '* * * * *', $$select cancel_stale_orders()$$);
select cron.schedule('expire-rewards', '5 * * * *', $$select expire_rewards()$$);
```

pg\_cron runs on UTC time. These two jobs do not depend on the time of day, so that is fine. Never use cron to decide what counts as 'today'; use the Asia/Kolkata order\_date instead.

## 15. API Specification (Supabase Edge Functions)

All functions return JSON. Success: the data object. Failure: an object with error code and message (for example item\_unavailable, outlet\_closed, reward\_invalid, invalid\_phone). Validate every input with zod, never log full phone numbers, and add rate limiting (for example 10 requests per minute per IP) on the public functions.

### 15.1 Public functions (customers, no login)

| Function | Input | Output |
| --- | --- | --- |
| get-menu | outletSlug | Business name, logo, brand color, outlet name, isOpen, today's items (price, photo, veg flag, soldOut, bestSeller flag), public loyalty rules (enabled, target, dailyCap, expiryDays), pickup note |
| lookup-loyalty | outletSlug, phone | stampsCurrent, stampsAddedToday, rewards (id, expiresAt, status), last 10 orders (token, total, date). No customer name or full history is returned |
| preview-order | outletSlug, phone, items | Subtotal, discount, total, stamps that this order would add, whether a reward would be earned |
| create-order | outletSlug, name, phone, items, optional rewardId, freeItemId, otpToken | orderId, razorpayOrderId, razorpayKeyId, totalPaise |
| get-order | orderId | Status, token number, items, total, stamps earned, reward earned. The order id is an unguessable uuid, so it works as the access key. The frontend polls this every 5 seconds |
| send-otp, verify-otp | phone (and code) | Only when require\_otp\_on\_redeem is on. Store a hash of the code in otp\_codes, expire it in 5 minutes, allow 5 attempts |
| razorpay-webhook | Raw Razorpay request | See section 16 |

Items format: a list of itemId and quantity pairs. The frontend never sends prices.

### 15.2 create-order step by step

1. Validate input: phone matches the 10 digit Indian pattern, 1 to 15 distinct items, quantity 1 to 20 each.
2. Load the outlet by slug. Reject if the business is not active, accepts\_orders is off, the outlet is closed, or the time is outside order\_hours.
3. Upsert the customer on (business\_id, phone) and update the name.
4. Load the items. Every item must belong to this business, be active, and have a daily\_availability row for today (India date) with is\_available true and is\_sold\_out false. Otherwise return item\_unavailable with the item names.
5. Calculate the subtotal from database prices.
6. If rewardId is sent: it must belong to this customer and business, be available and not expired, freeItemId must be in the cart and allowed by loyalty\_reward\_scope, and if require\_otp\_on\_redeem is on, otpToken must verify. Then set the discount to the price of one unit of that item and mark that unit as the free reward line.
7. In one transaction: insert the order as pending\_payment, insert order\_items as snapshots (name, price, counts\_for\_loyalty copied from the item), and reserve the reward with update ... where status = 'available' (if no row is updated, return reward\_invalid, so one reward can never be used twice).
8. If the total is more than 0: create the Razorpay order (amount in paise, currency INR, receipt = order id) using the business's keys read from Vault, and save razorpay\_order\_id on the order. Razorpay needs at least 100 paise.
9. If the total is 0 (customer only ordered the free item): skip Razorpay and call a free-order variant of mark\_order\_paid (same steps, no payment row).
10. Return the identifiers the frontend needs to open Razorpay checkout.

### 15.3 Staff functions (logged in)

Simple reads and writes use supabase-js directly with RLS (menu items, categories, availability, settings, staff). These need server code:

| Function | Who | What it does |
| --- | --- | --- |
| update\_order\_status (database function) | Owner, staff | Moves an order along the allowed steps in section 14.4 |
| refund-order | Owner | Calls the Razorpay refund API, then sets payment and order to refunded |
| save-razorpay-keys | Owner | Saves the key id, and stores key secret and webhook secret in Vault. Never returns the secrets |
| test-razorpay-connection | Owner | Makes a harmless call to Razorpay to confirm the keys work |
| create-business | Superadmin | Creates the business, default settings, first outlet and an owner login invite, and writes an audit log |
| invite-staff | Owner | Creates a staff login in the owner's business only |
| send-daily-summary (optional) | Scheduled | Builds the end-of-day totals for each owner |

## 16. Razorpay Webhook (the most important function)

Set up per business: in the Razorpay dashboard, add a webhook with URL /functions/v1/razorpay-webhook?b=BUSINESS\_ID, choose the events payment.captured, payment.failed and refund.processed, and set a webhook secret that you also save with save-razorpay-keys.

Steps:

1. Read the raw request body as text (do not parse it first).
2. Find the business from the b parameter and read its webhook secret from Vault.
3. Calculate HMAC SHA256 of the raw body using the secret and compare it to the x-razorpay-signature header with a constant-time comparison. If it does not match, return 400 and stop.
4. Insert the x-razorpay-event-id header into webhook\_events. If it already exists, return 200 immediately (a repeated event).
5. payment.captured: call mark\_order\_paid with the Razorpay order id, payment id, amount and method. If the order had already been cancelled (the customer paid after the timeout), refund the payment through the Razorpay API and set the order to refunded.
6. payment.failed: insert a payments row with status failed and the reason. The order stays pending so the customer can retry until the timeout.
7. refund.processed: set the payment to refunded and the order to refunded.
8. Set processed\_at on the webhook\_events row, or store the error text. Return 200 for handled events. Return 500 only for temporary problems (such as the database being down) so Razorpay retries.

Safety net: a scheduled function called reconcile-payments runs every 5 minutes. For orders still pending\_payment that are older than 2 minutes and have a razorpay\_order\_id, it asks Razorpay whether the order was paid, and if so calls mark\_order\_paid. This protects you if a webhook is lost.

## 17. Realtime, Storage and Messages

- Kitchen screen: run alter publication supabase\_realtime add table orders; The kitchen page subscribes to changes on orders filtered by outlet\_id. RLS applies, so only that business's staff receive events. When a new row reaches status paid, play the sound.
- Customer status page: no realtime login is possible for customers, so poll get-order every 5 seconds and stop when the status is collected or cancelled.
- Storage: public-read bucket named assets. Folder per business (business\_id/logo.png, business\_id/items/ITEM\_ID.jpg). Only owners can write to their folder. Resize images to under 300 KB in the browser before upload.
- WhatsApp or SMS messages for order ready: not part of version 1. Later, send-order-ready can be called from update\_order\_status when the status becomes ready.

## 18. Report Queries

Create these as SQL functions with security invoker, so RLS automatically limits them to the caller's business. Parameters are p\_from and p\_to (dates, India time).

```sql
-- Sales by day
select (paid_at at time zone 'Asia/Kolkata')::date as day,
       count(*) as orders, sum(total_paise) as sales_paise
  from orders
 where status in ('paid','preparing','ready','collected')
   and (paid_at at time zone 'Asia/Kolkata')::date between p_from and p_to
 group by 1 order by 1;

-- Top items
select oi.name_snapshot, sum(oi.quantity) as units,
       sum(oi.quantity * oi.unit_price_paise) as sales_paise
  from order_items oi join orders o on o.id = oi.order_id
 where o.status in ('paid','preparing','ready','collected')
   and (o.paid_at at time zone 'Asia/Kolkata')::date between p_from and p_to
 group by 1 order by units desc limit 10;

-- Orders per hour (busiest times)
select extract(hour from paid_at at time zone 'Asia/Kolkata') as hour, count(*) as orders
  from orders
 where status in ('paid','preparing','ready','collected')
   and (paid_at at time zone 'Asia/Kolkata')::date between p_from and p_to
 group by 1 order by 1;

-- Payment methods
select coalesce(method, 'unknown') as method, count(*), sum(amount_paise)
  from payments where status = 'captured'
   and (captured_at at time zone 'Asia/Kolkata')::date between p_from and p_to
 group by 1;

-- Loyalty summary
select count(*) filter (where status = 'redeemed') as redeemed,
       count(*) filter (where status = 'expired') as expired,
       count(*) filter (where status = 'available') as available,
       count(*) as earned
  from loyalty_rewards
 where (earned_at at time zone 'Asia/Kolkata')::date between p_from and p_to;
```

For the superadmin platform totals, create the same queries without the business filter, protected by an is\_superadmin() check inside the function.

## 19. Seed Data (010\_seed)

The prices and plan amounts below are examples. Change them to your real values.

```sql
insert into plans (name, price_paise_monthly, max_outlets) values
  ('Free', 0, 1), ('Basic', 49900, 2), ('Pro', 99900, 5);

insert into businesses (id, name, slug, status, plan_id, owner_email)
select '11111111-1111-1111-1111-111111111111', 'Roll & Load', 'roll-and-load', 'active', id, 'owner@rollandload.test'
  from plans where name = 'Free';

insert into business_settings (business_id) values ('11111111-1111-1111-1111-111111111111');

insert into outlets (id, business_id, name, slug, address) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Truck 1', 'truck1', 'Your truck location');

insert into categories (business_id, name, sort_order) values
  ('11111111-1111-1111-1111-111111111111', 'Shawarma', 1),
  ('11111111-1111-1111-1111-111111111111', 'Loaded fries', 2),
  ('11111111-1111-1111-1111-111111111111', 'Drinks', 3);

insert into menu_items (business_id, category_id, name, price_paise, is_veg, counts_for_loyalty, reward_eligible)
select '11111111-1111-1111-1111-111111111111', c.id, v.name, v.price, v.veg, v.loyal, v.loyal
  from (values
    ('Chicken Shawarma', 'Shawarma', 12000, false, true),
    ('Paneer Shawarma', 'Shawarma', 11000, true, true),
    ('Loaded Fries', 'Loaded fries', 13000, true, false),
    ('Peri Peri Fries', 'Loaded fries', 10000, true, false),
    ('Cold Drink', 'Drinks', 4000, true, false)
  ) as v(name, cat, price, veg, loyal)
  join categories c on c.name = v.cat and c.business_id = '11111111-1111-1111-1111-111111111111';

insert into daily_availability (outlet_id, item_id, business_id, date)
select '22222222-2222-2222-2222-222222222222', id, business_id, (now() at time zone 'Asia/Kolkata')::date
  from menu_items;
```

After creating the three dummy staff users in Supabase Authentication, copy their user ids and insert their profiles:

```sql
insert into profiles (id, business_id, role, full_name, email) values
  ('SUPERADMIN_AUTH_ID', null, 'superadmin', 'Super Admin', 'superadmin@rollandload.test'),
  ('OWNER_AUTH_ID', '11111111-1111-1111-1111-111111111111', 'owner', 'Owner', 'owner@rollandload.test'),
  ('KITCHEN_AUTH_ID', '11111111-1111-1111-1111-111111111111', 'staff', 'Kitchen', 'kitchen@rollandload.test');
```

Use strong passwords in the real project. The demo passwords from the frontend document are only for the mock version.

## 20. Mapping the Frontend Services to the Backend

Keep every function name and return shape from the frontend document (section 14). Only replace what is inside each function.

| Frontend service | Replace with |
| --- | --- |
| authService | Supabase Auth sign in, sign out, and a read of the profiles row for the role |
| menuService.getMenu | Edge Function get-menu |
| menuService (items, categories, availability) | supabase-js on menu\_items, categories, daily\_availability |
| orderService.createOrder | Edge Function create-order, then open Razorpay checkout |
| orderService.payOrder | Not needed. Razorpay checkout and the webhook replace it |
| orderService.getOrder | Edge Function get-order, polled every 5 seconds |
| orderService.listOrders | supabase-js on orders with filters |
| orderService.updateStatus | RPC call to update\_order\_status |
| loyaltyService.lookup, listRewards | Edge Function lookup-loyalty |
| loyaltyService.previewOrder | Edge Function preview-order |
| loyaltyService.getSettings, saveSettings | supabase-js on business\_settings |
| reportService | RPC calls to the report functions in section 18 |
| businessService | supabase-js on businesses, business\_settings, profiles, outlets, plus save-razorpay-keys and invite-staff |
| superService | supabase-js with superadmin policies, plus create-business |

## 21. Testing Checklist

Run each test in Razorpay test mode and a test Supabase project.

1. Security: create two test businesses. Log in as each owner and confirm neither can see the other's orders, items or customers. Confirm the browser cannot read business\_secrets, webhook\_events or token\_counters.
2. Prices: send a create-order request with a fake price and confirm the server ignores it.
3. Availability: a sold-out or unavailable item is rejected with item\_unavailable.
4. Payment success: pay with a test card or UPI. The order becomes paid only after the webhook, gets a token number, and appears on the kitchen screen.
5. Webhook repeat: send the same webhook twice. Only one payment row, one token and one loyalty update exist.
6. Bad signature: a webhook with a wrong signature returns 400 and changes nothing.
7. Amount mismatch: a captured amount different from the order total is rejected.
8. Token numbers: place 20 orders at the same time. Tokens are unique and restart from 1 the next day.
9. Loyalty cap: a customer at 0 stamps buys 4 shawarmas in one day and gets only 2 stamps. A second order the same day adds 0.
10. Reward earned: a customer at 5 stamps buys 2 shawarmas and gets one reward, and the stamps restart at 0.
11. Reward use: the reward makes one shawarma free, the order total drops, that free shawarma earns no stamp, and the reward becomes redeemed after payment.
12. Double use: two orders trying to use the same reward at once. Only one succeeds.
13. Unpaid order: wait for the timeout. The order is cancelled and a reserved reward becomes available again.
14. Late payment: pay an order after it was cancelled. It is refunded automatically.
15. Expiry: set a reward's expires\_at to the past and run expire\_rewards. It becomes expired and cannot be used.
16. Settings change: change the loyalty target to 5 and confirm the new rule applies from the next order, while old rewards keep their expiry.
17. Lost webhook: block the webhook, pay, and confirm reconcile-payments marks the order paid.
18. Refund: refund a paid order from the owner screen and confirm the status and payment update.

## 22. Deployment and Environment

| Variable | Where it lives | Notes |
| --- | --- | --- |
| SUPABASE\_URL | Frontend and functions | Public |
| SUPABASE\_ANON\_KEY | Frontend | Public, safe because of RLS |
| SUPABASE\_SERVICE\_ROLE\_KEY | Edge Function secrets only | Never in the frontend or in Git |
| Razorpay key id | business\_secrets table | Public key id |
| Razorpay key secret, webhook secret | Supabase Vault | Read only inside functions |
| APP\_URL | Functions | For links and CORS |
| OTP or messaging provider key | Function secrets | Only if used |

Go-live steps:

1. Run all migrations on the real project and seed the data.
2. Deploy the Edge Functions with the Supabase CLI and set their secrets.
3. Allow CORS only from your own domain.
4. Complete Razorpay KYC, add live keys with save-razorpay-keys, and add the live webhook.
5. Do one real small payment and one refund.
6. Remove the demo login box and the dummy OTP from the frontend.
7. Connect your domain, then print the QR code that opens /m/truck1.
8. Check the free plan's backup options in the Supabase dashboard, and export your data regularly until you move to a paid plan.
9. Remember the free project pauses after a week of inactivity, and upgrade to Pro before you onboard paying clients.

## 23. Step-by-Step Build Prompts for an AI Coding Tool

Give these one at a time, with sections 10 to 22 of this document attached. Test each step before the next.

Step 1:

```
Using the attached backend specification, create the Supabase migrations 001 to 006 (types, platform tables, menu tables, order tables, loyalty tables, indexes) exactly as written. Fix any SQL errors and tell me what you changed. Then write the seed file 010.
```

Step 2:

```
Create migration 007 with RLS: the helper functions, enable RLS on every table, and policies following the matrix in section 13.4, plus the extra triggers in 13.5. Then write SQL tests that prove two businesses cannot see each other's data.
```

Step 3:

```
Create migration 008 and 009: next_token, process_loyalty, mark_order_paid, update_order_status, cancel_stale_orders, expire_rewards, the free-order variant, and the cron schedules. Write SQL tests for the loyalty cases 9 to 13 in section 21.
```

Step 4:

```
Build the Edge Functions get-menu, lookup-loyalty, preview-order and get-order as specified in section 15, with zod validation, rate limiting and CORS limited to my domain.
```

Step 5:

```
Build create-order, razorpay-webhook, reconcile-payments and refund-order as specified in sections 15 and 16, using Razorpay test mode. Add tests for cases 4 to 8 and 14 to 18 in section 21.
```

Step 6:

```
Build save-razorpay-keys, test-razorpay-connection, create-business and invite-staff, storing secrets in Supabase Vault and writing audit logs.
```

Step 7:

```
In my existing React frontend, replace the mock implementations in src/services with real calls according to section 20. Keep every function name and return shape, do not change the pages, and add Supabase realtime to the kitchen screen. Show me each file you change.
```

Step 8:

```
Create the report SQL functions in section 18, connect them to the dashboard and reports pages, then walk me through the go-live steps in section 22.
```

## 24. Known Limits and Later Improvements

- Each business uses its own Razorpay account. A shared platform account with split payouts is a later, more regulated step.
- Partial refunds, GST invoice generation and order notes are not in version 1.
- WhatsApp and SMS order-ready messages are a later add-on and cost money per message.
- Phone-number lookup shows loyalty progress to anyone who knows the number. This is a convenience trade-off; the OTP option protects redemption, and only counts are shown, never names.
- Add error monitoring and uptime alerts before onboarding paying clients.

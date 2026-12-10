# Hungry Wheels / Roll & Load — Database Structure

This document explains the tables in the Supabase Postgres database, how they
relate, and how to inspect the data safely.

- **Project ref:** `xuyxlwjjscajqiytfdag`
- **Application schema:** `public`
- **Money:** always integer **paise** (`₹120 = 12000`)
- **Timestamps:** stored as `timestamptz` (UTC)
- **Business day:** `Asia/Kolkata`; `orders.order_date` and token numbers use it

---

## 1. Schemas

| Schema | What it is | Edit directly? |
| --- | --- | --- |
| `public` | Application tables and functions | Yes, carefully |
| `auth` | Supabase Auth users, identities, sessions | Only via Supabase Auth |
| `storage` | Uploaded files (`assets` bucket) | Via the app or Storage UI |
| `vault` | Encrypted Razorpay secrets | Never |
| `cron` | Scheduled jobs and run history | Only via migrations |
| `extensions` | `pgcrypto`, `pg_net`, etc. | No |
| `supabase_migrations` | Applied migration history | No |
| `realtime`, `pgbouncer`, `graphql` | Supabase internals | No |

Everything the app owns is in **`public`**.

---

## 2. Application tables by area

### 2.1 Platform and tenants

| Table | Key columns | Purpose |
| --- | --- | --- |
| `plans` | `id`, `name`, `price_paise_monthly`, `max_outlets`, `features`, `is_active` | Free / Basic / Pro plans |
| `businesses` | `id`, `name`, `slug`, `logo_url`, `brand_color`, `status`, `plan_id`, `feature_flags` | One row per tenant |
| `business_settings` | `business_id` (PK), loyalty rules, `accepts_orders`, `order_hours`, `pickup_note`, `welcome_message` | Editable per-business rules; replaces hardcoded constants |
| `settings_history` | `business_id`, `changed_by`, `setting_key`, `old_value`, `new_value`, `changed_at` | Audit trail of settings and branding changes |
| `business_secrets` | `business_id` (PK), `razorpay_key_id`, `*_vault_id` | Razorpay key id + pointers to Vault; real secrets never live here |
| `subscriptions` | `business_id`, `plan_id`, `status`, `trial_ends_at`, `current_period_end`, `last_paid_at` | Your billing records to clients |
| `profiles` | `id` (= `auth.users.id`), `business_id`, `role`, `full_name`, `email`, `is_active` | Maps a login to a role: `superadmin`, `owner`, `staff` |
| `audit_logs` | `business_id`, `actor_id`, `action`, `details` (jsonb), `created_at` | Important staff/system actions |

### 2.2 Menu

| Table | Key columns | Purpose |
| --- | --- | --- |
| `outlets` | `id`, `business_id`, `name`, `slug`, `address`, `is_open` | Each truck/location; one QR per outlet |
| `categories` | `id`, `business_id`, `name`, `sort_order` | Menu tabs (Shawarma, Loaded fries, Drinks) |
| `menu_items` | `id`, `business_id`, `category_id`, `name`, `price_paise`, `image_url`, `is_veg`, `counts_for_loyalty`, `reward_eligible`, `is_active`, `sort_order` | Products and prices |
| `daily_availability` | `outlet_id`, `item_id`, `business_id`, `date`, `is_available`, `is_sold_out` | What is on today’s menu at one outlet; PK is `(outlet_id, item_id, date)` |

### 2.3 Customers, orders and payments

| Table | Key columns | Purpose |
| --- | --- | --- |
| `customers` | `id`, `business_id`, `phone`, `name`, `last_order_at` | Unique on `(business_id, phone)`; no customer login |
| `token_counters` | `outlet_id`, `order_date`, `last_token` | Atomic daily token sequence; resets with the date |
| `orders` | `id`, `business_id`, `outlet_id`, `customer_id`, `order_date`, `token_number`, `status`, `subtotal_paise`, `discount_paise`, `total_paise`, `razorpay_order_id`, `reward_id`, `loyalty_processed_at`, timestamps | One row per order |
| `order_items` | `order_id`, `business_id`, `item_id`, `name_snapshot`, `unit_price_paise`, `quantity`, `is_free_reward`, `counts_for_loyalty` | Price/name snapshot so history survives menu changes |
| `payments` | `order_id`, `business_id`, `razorpay_order_id`, `razorpay_payment_id`, `amount_paise`, `status`, `method`, `failure_reason`, timestamps | One row per payment attempt / refund |
| `webhook_events` | `event_id` (unique), `event_type`, `business_id`, `payload`, `processed_at`, `error` | Makes Razorpay webhooks safe to repeat |
| `otp_codes` | `business_id`, `phone`, `code_hash`, `expires_at`, `attempts`, `verified_at` | Optional redemption OTP |
| `rate_limits` | `bucket_key` (PK), `window_started_at`, `hits` | Cross-isolate rate limiting for public functions |

### 2.4 Loyalty

| Table | Key columns | Purpose |
| --- | --- | --- |
| `loyalty_accounts` | `business_id`, `customer_id`, `stamps_current`, `stamps_lifetime` | Unique on `(business_id, customer_id)` |
| `loyalty_daily_log` | `business_id`, `customer_id`, `log_date`, `stamps_added` | Enforces the per-day cap |
| `loyalty_rewards` | `business_id`, `customer_id`, `source_order_id`, `earned_at`, `expires_at`, `status`, `reserved_order_id`, `redeemed_at` | Free shawarma rewards |

`orders.reward_id` references `loyalty_rewards(id)`.

### 2.5 Test result tables

These are **not part of the app**; they are written by the SQL test files in
`supabase/tests/`:

- `loyalty_test_results`
- `payment_test_results`
- `rls_test_results`

They can be ignored or dropped later.

---

## 3. Relationships

```
plans
  └── businesses
        ├── business_settings             1:1
        ├── business_secrets              1:1 (Vault IDs only)
        ├── subscriptions
        ├── profiles ──────────────────── auth.users
        ├── outlets
        │     └── daily_availability
        ├── categories
        │     └── menu_items
        ├── customers
        │     ├── loyalty_accounts        1:1
        │     ├── loyalty_daily_log
        │     └── loyalty_rewards
        └── orders
              ├── order_items
              ├── payments
              └── reward_id ──────────── loyalty_rewards
```

- A **business** owns outlets, categories, menu items, customers, orders and settings.
- An **order** belongs to one outlet and one customer, and has many order items.
- An **order** may reserve one loyalty reward.
- A **payment** belongs to an order; a **webhook event** confirms it.
- A **customer** has one loyalty account, daily stamp logs, and any number of rewards.
- **Token numbers** are per outlet per day and are only assigned when an order is paid.

---

## 4. Enums

| Enum | Values |
| --- | --- |
| `user_role` | `superadmin`, `owner`, `staff` |
| `business_status` | `pending`, `active`, `suspended` |
| `order_status` | `pending_payment`, `paid`, `preparing`, `ready`, `collected`, `cancelled`, `refunded` |
| `payment_status` | `created`, `captured`, `failed`, `refunded` |
| `reward_status` | `available`, `reserved`, `redeemed`, `expired` |
| `reward_scope` | `any_loyalty_item`, `cheapest_only`, `selected_items` |
| `subscription_status` | `trial`, `active`, `overdue`, `cancelled` |

---

## 5. Key database functions

| Function | Purpose |
| --- | --- |
| `next_token(outlet, date)` | Atomic daily token number |
| `process_loyalty(order_id)` | Adds stamps once per paid order, applies daily cap, issues rewards |
| `mark_order_paid(...)` | Webhook-only: marks paid, assigns token, records payment, redeems reward, runs loyalty |
| `mark_order_paid_free(order_id)` | Same for ₹0 reward-only orders |
| `update_order_status(order_id, new_status)` | Validates staff status transitions and writes an audit log |
| `cancel_stale_orders()` | Cron: cancels unpaid orders and releases reserved rewards |
| `expire_rewards()` | Cron: marks past-expiry rewards expired |
| `create_pending_order(...)` | Creates order + items + reserves reward in one transaction |
| `business_feature_enabled(business, flag)` | Reads superadmin feature flags (`loyalty`) |
| `report_sales_by_day`, `report_top_items`, `report_orders_per_hour`, `report_payment_methods`, `report_loyalty`, `report_platform_totals` | Reporting RPCs |
| `current_business_id()`, `current_app_role()`, `is_superadmin()` | RLS helpers |

Scheduled jobs (pg_cron): cancel stale orders, expire rewards, reconcile lost
webhooks, clean old OTPs and rate-limit rows.

---

## 6. Security model

- Every tenant table has `business_id` and Row Level Security.
- `current_business_id()` / `current_app_role()` / `is_superadmin()` drive policies.
- Customers have **no database access**; they use Edge Functions.
- Edge Functions use the service role and never expose it to the browser.
- `business_secrets`, `token_counters`, `webhook_events`, `otp_codes` and
  `rate_limits` have RLS on with no browser policies.
- Storage: public-read `assets` bucket; owners can write only under their
  `<business_id>/...` folder.
- Razorpay key secret and webhook secret are stored in **Supabase Vault**, not in
  normal tables.

---

## 7. Useful queries

```sql
-- Recent orders
select id, status, token_number, total_paise, created_at, paid_at
from orders
order by created_at desc
limit 20;

-- Today's menu for one outlet
select m.name, a.is_available, a.is_sold_out
from daily_availability a
join menu_items m on m.id = a.item_id
where a.outlet_id = '22222222-2222-2222-2222-222222222222'
  and a.date = (now() at time zone 'Asia/Kolkata')::date
order by m.name;

-- Available rewards
select business_id, customer_id, earned_at, expires_at, status
from loyalty_rewards
where status = 'available'
order by earned_at desc;

-- Recent webhook events (payment debugging)
select event_id, event_type, processed_at, error, received_at
from webhook_events
order by received_at desc
limit 20;

-- Captured payments
select razorpay_payment_id, amount_paise, method, status, captured_at
from payments
order by created_at desc
limit 20;

-- Sales by day (last 14 days)
select (paid_at at time zone 'Asia/Kolkata')::date as day,
       count(*) as orders,
       sum(total_paise) as sales_paise
from orders
where status in ('paid','preparing','ready','collected')
  and paid_at >= now() - interval '14 days'
group by 1
order by 1;
```

---

## 8. How to inspect the database

### Supabase Dashboard

| What | URL |
| --- | --- |
| Table Editor | `https://supabase.com/dashboard/project/xuyxlwjjscajqiytfdag/editor` |
| SQL Editor | `https://supabase.com/dashboard/project/xuyxlwjjscajqiytfdag/sql/new` |
| Auth users | `https://supabase.com/dashboard/project/xuyxlwjjscajqiytfdag/auth/users` |
| Storage | `https://supabase.com/dashboard/project/xuyxlwjjscajqiytfdag/storage/buckets` |
| Edge Function logs | `https://supabase.com/dashboard/project/xuyxlwjjscajqiytfdag/logs/edge-logs` |
| Postgres logs | `https://supabase.com/dashboard/project/xuyxlwjjscajqiytfdag/logs/postgres-logs` |

### pgAdmin (Session pooler)

| Field | Value |
| --- | --- |
| Host | `aws-1-ap-northeast-1.pooler.supabase.com` |
| Port | `5432` |
| Maintenance database | `postgres` |
| Username | `postgres.xuyxlwjjscajqiytfdag` |
| Password | your database password (not anon/service-role) |
| SSL mode | `Require` |

In pgAdmin:

```
Servers → your server → Databases → postgres → Schemas → public → Tables
```

Right-click a table → **View/Edit Data → First 100 Rows**.

### CLI from this repo

```bash
npx supabase db query --remote --read-only "select * from orders order by created_at desc limit 20"
npx supabase db query --remote --read-only --file query.sql
npx supabase migration list --linked
npx supabase db lint --remote
```

---

## 9. Safety rules

1. Edit only the **`public`** schema.
2. Never edit `auth`, `storage`, `vault`, `cron`, or `supabase_migrations` by hand.
3. Treat the database password and service-role key as secrets; never commit them.
4. Prefer read-only queries when investigating.
5. Take an export/backup before bulk updates or deletes.
6. Deleting a `businesses` row cascades to its outlets, menu, orders and loyalty data.
7. To hide a menu item, set `is_active = false` instead of deleting it.

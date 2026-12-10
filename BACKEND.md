# Hungry Wheels — Backend Status & Runbook

This document describes the backend that now backs the Roll & Load frontend. It
follows `Hungry Wheels Database Design and AI Build Prompt (1).md`, sections 10–22.

## 1. Status

| Area | Status |
| --- | --- |
| Database schema (001–006) | Applied |
| RLS + policies (007) | Applied |
| Database functions + cron (008–009) | Applied |
| Seed (010–011) | Applied |
| Rate limiting (012) | Applied |
| Vault readers / atomic order creation (013) | Applied |
| Reconcile cron (014) | Applied (needs Vault secrets to do work) |
| Razorpay secret storage (015) | Applied |
| Reports, Realtime, guards, audit RPC (016) | Applied |
| Per-order stamps + target-change loyalty fix (017) | Applied |
| OTP / rate-limit housekeeping (018) | Applied |
| Customer loyalty aggregates (019) | Applied |
| Owner cancel order (020) | Applied |
| API role grants (021) | Applied |
| Loyalty units report + staff availability guard (022) | Applied |
| Public `assets` Storage bucket (023) | Applied |
| Advisor hardening (024) | Applied |
| Superadmin feature flags enforced (025) | Applied |
| Branding changes in settings history (026) | Applied |
| Storage owner SELECT policy for upserts (027) | Applied |
| Menu/logo image uploads to Storage | Implemented |
| In-app order alerts (banner + chime) | Implemented |
| Edge Functions | Deployed |
| Frontend service layer | Migrated from mocks to the real backend |

> **Important fix:** `016_integration_helpers.sql` was previously corrupted with
> invalid SQL and an embedded “stop / do not fix” instruction. It has been
> rewritten from scratch. The corrupt version was never applied to the database.

## 2. Architecture

- **Postgres (Supabase)** — all data, money as integer paise, India business day.
- **Row Level Security** — every tenant table is scoped by `business_id` through
  `current_business_id()` / `is_superadmin()`.
- **Edge Functions** — all customer and payment actions, plus staff actions that
  need the service role or Razorpay.
- **Razorpay** — one account per business; key secret and webhook secret live in
  Supabase Vault, never in the browser.
- **Realtime** — kitchen board subscribes to `orders`.
- **pg_cron** — cancel stale orders, expire rewards, clean up OTPs/rate limits,
  reconcile lost webhooks.
- **Storage** — public-read `assets` bucket; owners write only under their
  business folder.

## 3. Edge Functions

Public (deployed with JWT verification off, rate limited):

| Function | Purpose |
| --- | --- |
| `get-menu` | Today's menu for `/m/:outletSlug` |
| `lookup-loyalty` | Stamp card, rewards, last 10 orders (no names) |
| `preview-order` | Server-side cart pricing and loyalty preview |
| `create-order` | Rebuilds prices, creates the order, creates the Razorpay order |
| `send-otp` / `verify-otp` | Optional redemption OTP |
| `get-order` | Status page polling (order uuid is the access key) |
| `razorpay-webhook` | Verifies signature, stores event id, marks paid |
| `reconcile-payments` | Scheduled safety net for lost webhooks |

Staff (JWT required):

| Function | Who | Purpose |
| --- | --- | --- |
| `refund-order` | Owner | Razorpay refund + status updates |
| `save-razorpay-keys` | Owner | Stores key id + Vault secrets |
| `test-razorpay-connection` | Owner | Harmless Razorpay read |
| `create-business` | Superadmin | Business + settings + outlet + owner invite |
| `invite-staff` | Owner | Staff invite in the owner's business only |

Internal database functions (`mark_order_paid`, `process_loyalty`, `next_token`,
Vault readers, rate limiter, cleanup jobs) are executable by the service role
only.

## 4. First-run setup

### 4.1 Frontend environment

`.env` (git-ignored):

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable or anon key>
```

### 4.2 Function secrets

Set these with the Supabase CLI (or Dashboard → Edge Functions → Secrets):

```bash
# Lock CORS to the deployed site plus local dev origins
npx supabase secrets set ALLOWED_ORIGINS=https://your-site.vercel.app,http://localhost:5173,http://localhost:5174

# Option A: real SMS for redemption OTP
npx supabase secrets set TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=... TWILIO_FROM=+1...

# Option B: local/testing only — a fixed code is accepted and shown in checkout
npx supabase secrets set OTP_DEV_CODE=123456
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected by Supabase and must
never be placed in the frontend.

### 4.3 Reconcile cron (Vault)

The `reconcile-payments` cron (migration 014) needs two Vault secrets so it can
call the Edge Function. Run once in the SQL editor:

```sql
select vault.create_secret('https://<project-ref>.supabase.co', 'supabase_url');
-- Use the project's service-role/secret key. On projects with the new API keys
-- this is the `sb_secret_...` value, not the legacy service_role JWT.
select vault.create_secret('<service_role_or_secret_key>', 'service_role_key');
```

If the secrets already exist, update them instead:

```sql
select vault.update_secret(
  (select id from vault.secrets where name = 'service_role_key'),
  '<service_role_or_secret_key>',
  'service_role_key'
);
```

Until these exist the job runs and does nothing; normal webhook handling is
unaffected. This project already has both secrets set and the scheduled call has
been verified to return 200.

### 4.4 Razorpay

1. Owner → **Business settings → Payments**: enter the Razorpay key id, key
   secret and webhook secret, then **Test connection**.
2. Razorpay dashboard → Webhooks:
   - URL: `https://<project-ref>.supabase.co/functions/v1/razorpay-webhook?b=<business_id>`
   - Events: `payment.captured`, `payment.failed`, `refund.processed`
   - Secret: the same webhook secret saved above.
3. Use test keys until go-live.

### 4.5 Staff logins

Create users in Supabase → Authentication, then run
`supabase/migrations/011_seed_profiles.sql` (it maps by email and is safe to
re-run). The repository does **not** contain the passwords of the seeded users.

In Supabase → Authentication → URL configuration, set the Site URL to the
deployed frontend and add the same origin to the redirect allow-list. The
“Forgot password” link uses `resetPasswordForEmail` with
`<origin>/login` as the redirect.

### 4.6 Image uploads

Menu photos and the business logo are uploaded from the owner pages to the
public-read `assets` bucket (backend spec §17):

- `<business_id>/logo.<ext>` — business logo
- `<business_id>/items/<item_id>.<ext>` — item photo

The browser resizes/re-encodes each image to under 300 KB before upload. Storage
RLS (migration 007) only lets an owner write inside their own business folder, so
the upload uses the signed-in owner's JWT; no server secret is exposed. A
superadmin creating a brand-new business can still attach a small logo as a data
URL until the owner signs in.

### 4.7 Order alerts

Owner and staff pages now share a global new-order alert:

- Bell icon in the header → **Enable alerts** / **Test sound** / **Turn off sound**.
- A paid order shows a banner with token, item count and total, plus **Open kitchen**.
- Realtime delivers instantly; a 15-second poll is the fallback.
- The chime repeats every 12 seconds until dismissed or opened (while the tab is visible).
- Browsers need one tap before audio is allowed; the bell button and the banner’s
  **Enable sound** button both unlock it.
- The kitchen page has its own board and sound; global banners are suppressed there.
- Browser notifications are used only when the tab is hidden and permission is
  granted. Full background push (PWA/service worker) and Telegram are separate
  later layers.

### 4.8 Daily availability

The customer menu shows only items with a `daily_availability` row for today
(Asia/Kolkata). The owner must open **Admin → Today's availability** each morning
and press **Save today's menu** (or use **Copy yesterday's menu**). This is what
makes the public menu and `create-order` agree.

## 5. Local verification

```bash
npm install
npm run typecheck
npm run build
npm run dev
```

Apply migrations to a test project:

```bash
npx supabase link --project-ref <ref>
npx supabase db push --remote --dry-run
npx supabase db push --remote
```

Deploy functions:

```bash
# Public, no JWT
npx supabase functions deploy get-menu lookup-loyalty preview-order get-order \
  create-order send-otp verify-otp razorpay-webhook reconcile-payments \
  --no-verify-jwt --use-api

# Staff, JWT required
npx supabase functions deploy refund-order save-razorpay-keys \
  test-razorpay-connection create-business invite-staff --use-api
```

SQL acceptance tests (run in the Supabase SQL editor, then check the final
`pass = true` result):

- `supabase/tests/rls_isolation.sql` — two businesses cannot see each other.
- `supabase/tests/loyalty_cases.sql` — daily cap, reward issue, double-use, timeout.
- `supabase/tests/payment_cases.sql` — payment, idempotency, amount mismatch,
  tokens, expiry, settings change, refund.

Public smoke tests:

```bash
curl -s -X POST "https://<ref>.supabase.co/functions/v1/get-menu" \
  -H "Authorization: Bearer <anon>" -H "apikey: <anon>" \
  -H "content-type: application/json" \
  -d '{"outletSlug":"truck1"}'
```

## 6. Verification performed

- `npm run typecheck` and `npm run build` pass.
- All 25 migrations are applied on the linked project (`supabase migration list`).
- `supabase db lint --remote` reports no schema errors.
- `supabase db advisors` reports no ERROR-level findings (warnings are the
  intentional SECURITY DEFINER RPCs, RLS performance suggestions and Auth
  leaked-password protection, which is a dashboard setting).
- SQL acceptance tests pass: `rls_isolation.sql`, `loyalty_cases.sql`,
  `payment_cases.sql`.
- Live smoke tests passed for `get-menu`, `lookup-loyalty`, `preview-order`,
  `get-order`, validation errors and the free-reward order path
  (total 0 → paid → token → reward redeemed → no stamp).
- The scheduled `reconcile-payments` call was invoked through
  `trigger_reconcile_payments()` and returned HTTP 200.

## 7. Remaining manual steps

1. Save Razorpay test keys in **Business settings → Payments**.
2. Add the Razorpay webhook URL/secret for the business.
3. Configure SMS (Twilio) or `OTP_DEV_CODE` only if enabling OTP on redeem.
4. Set `ALLOWED_ORIGINS` to the deployed frontend origin.
5. Set the Supabase Auth Site URL/redirect allow-list.
6. Reset/choose passwords for the seeded staff users in Supabase Auth.
7. Save **Today's availability** each morning before service.

## 8. Known limitations

- **No Razorpay keys saved yet** → paid checkout returns
  `payment_not_configured`. Free-reward-only orders still work.
- **OTP** needs Twilio or `OTP_DEV_CODE`; otherwise enabling
  `require_otp_on_redeem` makes redemption fail with `otp_unavailable`.
- **CORS** defaults to `*` until `ALLOWED_ORIGINS` is set.
- **Multiple outlets:** the owner availability screen currently edits the first
  outlet only. The schema, QR links and customer menu already support multiple
  outlets; the screen needs an outlet selector.
- **Partial refunds, GST invoices, SMS/WhatsApp ready messages** remain out of
  scope for v1, as the design document says.
- **Production hardening:** add error monitoring, uptime alerts, and a real
  privacy policy before onboarding paying clients.


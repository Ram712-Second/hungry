# Roll & Load — Project Status & Roadmap

> **Roll & Load** — a multi-tenant, mobile-first QR food-ordering platform for food trucks in India.
> This document describes **what is currently built** in this repository and **what remains to be done** before launch.
>
> Spec source of truth: [`Hungry Wheels Frontend Pages Guide for Lovable.md`](./Hungry%20Wheels%20Frontend%20Pages%20Guide%20for%20Lovable.md) (Frontend Specification v2.0).
>
> **Nature of the current build:** the frontend is now backed by the real
> Supabase project (Postgres + RLS + Edge Functions + Realtime) and Razorpay.
> The mock services are no longer used by the pages. See
> [`BACKEND.md`](./BACKEND.md) for the backend status, migrations, deployment
> commands and the remaining setup steps (Razorpay keys, SMS/OTP, Vault cron
> secrets). Seeded test users exist in Supabase Auth; their passwords are not
> stored in the repository.

---

## 1. At a glance

| Item | Value |
| --- | --- |
| App name | Roll & Load |
| Package version | `2.0.0` |
| Type | React SPA + Supabase backend (Postgres, RLS, Edge Functions, Realtime) |
| Language | TypeScript + React 18 |
| Build tool | Vite 5 |
| Styling | Tailwind CSS v3 + shadcn/ui-style components (Radix UI) |
| Routing | React Router v6 |
| Forms | react-hook-form + zod |
| Charts | Recharts |
| Toasts | sonner |
| Icons | lucide-react |
| Data | Supabase Postgres; customer actions via Edge Functions |
| Payments | Razorpay (per-business keys in Vault) |
| Git remote | `https://github.com/Ram712-Second/hungry.git` (branch `main`) |
| Build order progress | Frontend steps 1–7 complete; backend implemented and deployed |

---

## 2. Tech stack & tooling

**Runtime dependencies** (`package.json`): React 18, react-router-dom 6, react-hook-form 7 + `@hookform/resolvers` + zod 3, Radix UI primitives (dialog, dropdown-menu, select, switch, tabs, scroll-area, separator, accordion, avatar, checkbox, label, popover, progress, radio-group, slot), class-variance-authority, clsx, tailwind-merge, tailwindcss-animate, lucide-react, recharts, sonner.

**Dev dependencies:** TypeScript 5, Vite 5, `@vitejs/plugin-react`, Tailwind 3, PostCSS, Autoprefixer, `@types/*`.

**Scripts**

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check (`tsc -b`) then production build |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | Type-check only (`tsc --noEmit`) |

**Conventions**
- Path alias `@/*` → `src/*`.
- Money is stored as **integer paise** and rendered only through `formatINR()` (plus `formatINRCompact`, `formatRupees`, `rupeesToPaise`, `paiseToRupees`).
- Tailwind config is loaded via sucrase — **hyphenated config keys must be quoted** (a historical build break).
- Pages never touch the mock DB directly — everything goes through `src/services`.

---

## 3. How to run

```bash
npm install
npm run dev      # dev server (default http://localhost:5173)
npm run build    # production build
```

### Staff logins

The seeded test users are:

| Role | Email | Lands on |
| --- | --- | --- |
| Superadmin | `superadmin@rollandload.test` | `/super` |
| Owner | `owner@rollandload.test` | `/admin` |
| Kitchen staff | `kitchen@rollandload.test` | `/kitchen` |

> Their passwords are managed in Supabase Auth (Dashboard → Authentication).
> They are **not** stored in the repository, and the login page no longer shows
> demo credentials. Create or reset users from the Supabase dashboard.

### Customer fixtures

Customers need no login — they are identified by phone number. Redemption OTP
is only used when the owner enables it and an SMS provider (or `OTP_DEV_CODE`
for local testing) is configured. See [`BACKEND.md`](./BACKEND.md).

The default outlet menu is at `/m/truck1`. The owner must save **Today's
availability** each morning before the public menu shows items.

---

## 4. Routes

All routes are defined in [`src/App.tsx`](./src/App.tsx).

### Customer (no login)

| Route | Page |
| --- | --- |
| `/m/:outletSlug` | Menu (with cart sheet) |
| `/m/:outletSlug/checkout` | Checkout + mock payment |
| `/m/:outletSlug/order/:orderId` | Order status / token |
| `/m/:outletSlug/rewards` | My loyalty card |

### Staff / admin

| Route | Role | Page |
| --- | --- | --- |
| `/login` | public | Login |
| `/kitchen` | `staff`, `owner` | Kitchen board |
| `/admin` | `owner` | Dashboard |
| `/admin/orders` | `owner` | Orders |
| `/admin/menu` | `owner` | Menu items |
| `/admin/availability` | `owner` | Today's availability |
| `/admin/loyalty` | `owner` | Loyalty settings |
| `/admin/reports` | `owner` | Reports |
| `/admin/qr` | `owner` | QR codes |
| `/admin/staff` | `owner` | Staff |
| `/admin/settings` | `owner` | Business settings |
| `/super` | `superadmin` | Platform dashboard |
| `/super/businesses` | `superadmin` | Businesses |
| `/super/businesses/:id` | `superadmin` | Business detail |
| `/super/plans` | `superadmin` | Plans |
| `/super/subscriptions` | `superadmin` | Subscriptions |
| `/super/audit` | `superadmin` | Audit logs |

### Public

| Route | Page |
| --- | --- |
| `/` | Redirect → `/login` |
| `/terms` | Terms of Service |
| `/privacy` | Privacy Policy |
| `*` | 404 Not found |

---

## 5. What is currently built

### 5.1 Roles & access control
- **Roles:** `superadmin`, `owner`, `staff`.
- [`RoleGuard`](./src/components/shared/RoleGuard.tsx) redirects unauthenticated users to `/login` and renders [`AccessDenied`](./src/components/shared/AccessDenied.tsx) for the wrong role; `FullPageLoader` shows while the session initializes.
- [`AuthContext`](./src/context/AuthContext.tsx) holds the dummy session; [`CartContext`](./src/context/CartContext.tsx) holds the cart (persisted to the browser so it survives refresh).

### 5.2 Customer pages
- **Menu** ([`MenuPage`](./src/pages/customer/MenuPage.tsx)): outlet logo/name, open/closed banner, loyalty banner, "check my free shawarma" box, sticky category tabs, item cards (photo, name, description, veg/non-veg, price, add, sold-out), floating cart bar, best-seller badges.
- **Cart** ([`CartSheet`](./src/components/customer/CartSheet.tsx)): line items with quantity stepper/remove, pickup note, line totals, subtotal, total.
- **Checkout** ([`CheckoutPage`](./src/pages/customer/CheckoutPage.tsx)): order summary, name + phone, loyalty progress box, free-reward card with item picker, OTP box, Pay now, **Terms & Privacy links**, mock gateway dialog.
- **Order status** ([`OrderStatusPage`](./src/pages/customer/OrderStatusPage.tsx)): token badge, status timeline, order lines, loyalty result + stamp card, ready message, order-again.
- **My loyalty card** ([`RewardsPage`](./src/pages/customer/RewardsPage.tsx)): phone lookup, stamp card, rule text, rewards list with status/expiry, last 10 orders.

### 5.3 Kitchen
- **Kitchen board** ([`KitchenPage`](./src/pages/kitchen/KitchenPage.tsx)): top bar (outlet, accepting-orders switch, clock, mute), three columns (New / Preparing / Ready), order cards with one-tap status actions, "Simulate new order", footer (orders today, sales today), 5s polling, Web-Audio beep on new orders.

### 5.4 Owner pages
- Dashboard, Orders (search/filters, detail sheet, cancel/refund, export), Menu items (+ [`MenuItemDialog`](./src/components/admin/MenuItemDialog.tsx), [`CategoryManager`](./src/components/admin/CategoryManager.tsx)), Today's availability, Loyalty settings, Reports (recharts), QR codes ([`QRCodeCard`](./src/components/admin/QRCodeCard.tsx)), Staff ([`StaffDialog`](./src/components/admin/StaffDialog.tsx)), Business settings.

### 5.5 Superadmin pages
- Platform dashboard, Businesses (+ [`BusinessDialog`](./src/components/super/BusinessDialog.tsx)), Business detail (tabs), Plans (+ [`PlanDialog`](./src/components/super/PlanDialog.tsx)), Subscriptions, Audit logs.

### 5.6 Shared infrastructure
- **Order alerts:** a global paid-order banner + chime for owner/staff pages, with
  a header bell to enable/test the sound. Realtime + 15s polling fallback; the
  kitchen board keeps its own sound.
- **Layouts:** [`CustomerShell`](./src/components/shared/CustomerShell.tsx), [`AdminLayout`](./src/components/shared/AdminLayout.tsx), [`SkipLink`](./src/components/shared/SkipLink.tsx).
- **Primitives:** `PageHeader`, `StatCard`, `ChartCard`, `DataTable<T>`, `StatusBadge`, `States` (`EmptyState` / `ErrorState` / `LoadingSkeleton` / `InlineNotice`), `ConfirmDialog`, `FormField`, `ImageUpload`, `ToggleRow`, `SettingsSection`, `PriceText`, `PhoneInput`, `OtpInput`.
- **UI kit:** 25 shadcn-style components under [`src/components/ui`](./src/components/ui).
- **Theme:** [`ThemeProvider`](./src/components/shared/ThemeProvider.tsx) drives light/dark mode; brand tokens live in [`src/index.css`](./src/index.css) + `tailwind.config.js`.

### 5.7 Services layer (real backend)

The pages still call only these services; the implementations now talk to
Supabase/Edge Functions instead of the in-memory mock. `src/mock/*` remains only
for placeholder image helpers.

| Service | Responsibility |
| --- | --- |
| [`authService`](./src/services/authService.ts) | Supabase Auth `login`, `logout`, `restore`, `currentUser` |
| [`menuService`](./src/services/menuService.ts) | `get-menu` + Supabase menu/availability writes |
| [`orderService`](./src/services/orderService.ts) | `create-order`, `get-order`, RLS order lists, status RPCs, refund |
| [`loyaltyService`](./src/services/loyaltyService.ts) | `lookup-loyalty`, `preview-order`, settings + history, OTP |
| [`reportService`](./src/services/reportService.ts) | `report_*` SQL functions |
| [`businessService`](./src/services/businessService.ts) | settings, staff, outlets, Razorpay key Edge Functions |
| [`storageService`](./src/services/storageService.ts) | resized image uploads to the public `assets` Storage bucket |
| [`superService`](./src/services/superService.ts) | businesses, plans, subscriptions, audit, platform stats |
| [`backend.ts`](./src/services/backend.ts) | Edge Function error unwrapping / friendly messages |
| [`context.ts`](./src/services/context.ts) | active business / outlet helpers |

### 5.8 Design system
Tokens from spec §13 live in `src/index.css` / `tailwind.config.js`:

| Token | Value | Use |
| --- | --- | --- |
| Primary (orange) | `#F26B1D` | Buttons, links, active states |
| Accent (yellow) | `#FFD23F` | Highlights, stamps, badges |
| Deep red | `#B5231A` | Alerts, destructive |
| Dark brown | `#1F1A17` | Dark backgrounds |
| Cream | `#FFF3DC` | Light backgrounds |

Status colors: New = orange, Preparing = yellow, Ready = green, Collected = grey, Cancelled/Refunded = red. Typography is Poppins; customer pages enforce 16px minimum text/inputs and 44px minimum touch targets.

### 5.9 Build order status (§9)

| Step | Description | Status |
| --- | --- | --- |
| 1 | Setup, theme, shared components, mock data, services, login + role guard | ✅ Done |
| 2 | Customer pages (menu, cart, checkout + mock pay, status, loyalty) | ✅ Done |
| 3 | Kitchen screen | ✅ Done |
| 4 | Owner: dashboard, orders, menu, availability | ✅ Done |
| 5 | Owner: loyalty, settings, staff, reports, QR | ✅ Done |
| 6 | Superadmin pages | ✅ Done |
| 7 | Polish: loading/empty/error, responsive, accessibility, 404, terms & privacy | ✅ Done |

---

## 6. What still needs to be done

### 6.1 Blockers before production (from spec §11)
1. ~~**Connect a real backend (Supabase).**~~ Done — the service layer in
   `src/services/` now uses Supabase and the Edge Functions. See
   [`BACKEND.md`](./BACKEND.md).
2. ~~**Real authentication.**~~ Done — Supabase Auth + `profiles` + RLS. The
   demo credentials box and `DUMMY_OTP` constant have been removed.
3. ~~**Real payments (Razorpay).**~~ Done — `create-order`, the verified
   webhook and `refund-order`. Each business must save its Razorpay keys in
   Business settings before paid checkout works.
4. ~~**Persist data.**~~ Done — cart stays client-side by design; orders,
   loyalty, menu and settings are persisted in Postgres.

### 6.2 Multi-tenant & branding
5. **Per-business brand color.** `Business.brandColor` exists in the type; wire it into `ThemeProvider` so each business overrides the brand token at runtime (spec §13 intent).
6. **Real logo assets.** The spec calls for a logo set (dark/orange main, round badge for stickers, bold yellow for banners). The repo currently ships a single placeholder `public/logo.jpg` plus a remote `BRAND_BADGE` in `images.ts` — replace with the final asset set.

### 6.3 Quality, testing & ops
7. **Automated tests** — none exist yet. Add unit tests (services, `formatINR`, loyalty rules) and end-to-end tests (Playwright/Cypress) for the acceptance scenarios in §15.
8. **CI/CD** — wire `npm run build` + tests into GitHub Actions; deploy to Vercel/Netlify, and move configuration into environment variables.
9. **Deeper accessibility pass** — a manual audit (screen reader, focus order, color contrast in both themes) and a real 360px device check.
10. **Error monitoring / analytics** — add an error reporter and basic product analytics.

### 6.4 Known limitations (to be aware of)
- **Razorpay keys are per business** and must be saved in Business settings before paid checkout works.
- **OTP on redeem** needs Twilio secrets or `OTP_DEV_CODE`; otherwise leave the setting off.
- **Daily availability** must be saved by the owner each morning; items without a row for today are hidden.
- **Image uploads** are resized in the browser and stored in the public `assets` bucket; a superadmin creating a brand-new business can only attach a small data-URL logo until the owner signs in.
- **Multiple outlets:** the owner availability screen currently edits the first outlet only.
- QR images are rendered by the live `api.qrserver.com` service — they need internet access.
- QR codes encode the current origin (`localhost`), so they are **not scannable from a phone** unless the dev server is exposed on the LAN (`npm run dev -- --host`).
- No offline support / no PWA.

### 6.5 Explicitly out of scope for now
- SMS / WhatsApp order-ready notifications (redemption OTP is implemented separately).
- Hardware printing integration for kitchen tickets.
- Native mobile apps.

---

## 7. Acceptance checklist status (§15)

| Check | Status |
| --- | --- |
| Every route opens; wrong role redirected / Access denied | ✅ |
| Seeded staff logins work and land correctly | ✅ (passwords managed in Supabase Auth) |
| Every page has loading / empty / error states + §12 elements | ✅ |
| Customer pages at 360px; admin at phone/tablet/desktop; light + dark | ✅ (code-level; manual device pass recommended) |
| All money as paise via one `formatINR` | ✅ |
| Cart survives refresh; failed payment keeps cart + retry | ✅ |
| Loyalty scenarios (`supabase/tests/loyalty_cases.sql`) | ✅ |
| Backend RLS isolation + payment cases | ✅ |
| Loyalty settings changes reflect without code changes | ✅ |
| Kitchen realtime + sound + status moves | ✅ |
| Availability on/off + sold-out affect customer menu | ✅ |
| Sales numbers agree with database orders | ✅ |
| No secrets in code; demo login/OTP artifacts removed | ✅ |
| Reusable components used; pages call only §14 services | ✅ |

---

## 8. Repository layout

```
Hungry/
├─ public/                      static assets (logo.jpg, favicons)
├─ src/
│  ├─ components/
│  │  ├─ ui/                   shadcn-style primitives (25)
│  │  ├─ shared/               layouts, guards, tables, states, form bits
│  │  ├─ customer/             cart sheet, item card, timeline, stamp card…
│  │  ├─ admin/                menu/category/staff/order dialogs, QR card
│  │  ├─ kitchen/              order card
│  │  └─ super/                business + plan dialogs
│  ├─ context/                 AuthContext, CartContext
│  ├─ lib/                     constants, format, helpers, nav, utils
│  ├─ mock/                    db, seed, images (dummy data)
│  ├─ pages/                   customer / kitchen / admin / super / auth / legal / 404
│  ├─ services/                real Supabase/Edge Function service layer
│  ├─ types/                   shared TypeScript types
│  ├─ App.tsx                  routes
│  ├─ main.tsx                 entry
│  └─ index.css                theme tokens + utilities
├─ index.html
├─ tailwind.config.js
├─ vite.config.ts
├─ package.json
├─ README.md                   (one-line placeholder)
└─ PROJECT.md                  this file
```

---

## 9. Glossary of key conventions

- **Paise** — every monetary value is an integer number of paise (`₹1 = 100 paise`) and is formatted only through `formatINR`.
- **`withDelay` / `withMutation`** — service helpers that simulate network latency and occasional failure so loading/error states are exercised.
- **§9 build order** — the 7-step plan from the spec; steps are delivered one at a time with a checkpoint.
- **Spec §11 "Notes for Later"** — the explicit list of things to remove/replace when the real backend and payments are connected.

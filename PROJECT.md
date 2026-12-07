# Roll & Load — Project Status & Roadmap

> **Roll & Load** — a multi-tenant, mobile-first QR food-ordering platform for food trucks in India.
> This document describes **what is currently built** in this repository and **what remains to be done** before launch.
>
> Spec source of truth: [`Hungry Wheels Frontend Pages Guide for Lovable.md`](./Hungry%20Wheels%20Frontend%20Pages%20Guide%20for%20Lovable.md) (Frontend Specification v2.0).
>
> **Nature of the current build:** frontend only. All data is dummy, all logins are dummy, and there is no backend, no real payments and no real authentication. Supabase + Razorpay are intended to replace the mock services later (§11 of the spec).

---

## 1. At a glance

| Item | Value |
| --- | --- |
| App name | Roll & Load |
| Package version | `2.0.0` |
| Type | Frontend-only SPA (demo / prototype) |
| Language | TypeScript + React 18 |
| Build tool | Vite 5 |
| Styling | Tailwind CSS v3 + shadcn/ui-style components (Radix UI) |
| Routing | React Router v6 |
| Forms | react-hook-form + zod |
| Charts | Recharts |
| Toasts | sonner |
| Icons | lucide-react |
| Data | In-memory mock DB (no persistence, no network) |
| Git remote | `https://github.com/Ram712-Second/hungry.git` (branch `main`) |
| Build order progress | **Steps 1–7 of §9 complete** |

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

### Demo staff logins

| Role | Email | Password | Lands on |
| --- | --- | --- | --- |
| Superadmin | `superadmin@rollandload.test` | `Super@123` | `/super` |
| Owner | `owner@rollandload.test` | `Owner@123` | `/admin` |
| Kitchen staff | `kitchen@rollandload.test` | `Kitchen@123` | `/kitchen` |

> These live in [`src/lib/constants.ts`](./src/lib/constants.ts) (`DEMO_CREDENTIALS`) and are shown in a "DEMO" box on the login page. **They must be removed before launch** (§11).

### Demo customer fixtures

Customers need no login — they are identified by phone number. Dummy OTP for any phone: **`123456`**.

| Phone | Situation |
| --- | --- |
| `9000000001` | New customer, 0 of 7 stamps |
| `9876543210` | 5 of 7 stamps, no reward yet |
| `9123456780` | Has 1 free shawarma reward (expires ~40 days) |

The default outlet menu is at `/m/truck1`.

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
- **Layouts:** [`CustomerShell`](./src/components/shared/CustomerShell.tsx), [`AdminLayout`](./src/components/shared/AdminLayout.tsx), [`SkipLink`](./src/components/shared/SkipLink.tsx).
- **Primitives:** `PageHeader`, `StatCard`, `ChartCard`, `DataTable<T>`, `StatusBadge`, `States` (`EmptyState` / `ErrorState` / `LoadingSkeleton` / `InlineNotice`), `ConfirmDialog`, `FormField`, `ImageUpload`, `ToggleRow`, `SettingsSection`, `PriceText`, `PhoneInput`, `OtpInput`.
- **UI kit:** 25 shadcn-style components under [`src/components/ui`](./src/components/ui).
- **Theme:** [`ThemeProvider`](./src/components/shared/ThemeProvider.tsx) drives light/dark mode; brand tokens live in [`src/index.css`](./src/index.css) + `tailwind.config.js`.

### 5.7 Services layer (mock)

| Service | Responsibility |
| --- | --- |
| [`authService`](./src/services/authService.ts) | `login`, `logout`, `currentUser` |
| [`menuService`](./src/services/menuService.ts) | menu, items, availability |
| [`orderService`](./src/services/orderService.ts) | create / pay / get / list / update status / cancel |
| [`loyaltyService`](./src/services/loyaltyService.ts) | lookup, preview, rewards, settings |
| [`reportService`](./src/services/reportService.ts) | dashboard + sales reports |
| [`businessService`](./src/services/businessService.ts) | settings, staff, outlets |
| [`superService`](./src/services/superService.ts) | businesses, plans, subscriptions, audit, platform stats |
| [`api.ts`](./src/services/api.ts) | `withDelay` / `withMutation` / `fail` helpers |
| [`context.ts`](./src/services/context.ts) | active business / outlet helpers |

The mock DB is built once in [`src/mock/db.ts`](./src/mock/db.ts) from [`src/mock/seed.ts`](./src/mock/seed.ts); images come from [`src/mock/images.ts`](./src/mock/images.ts).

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
1. **Connect a real backend (Supabase).** Replace the mock service implementations in `src/services/` with Supabase queries — **pages must not change**, only the service layer. Use the separate database-design document for the schema.
2. **Real authentication.** Replace dummy logins with Supabase Auth; enforce role checks server-side (RLS). Remove `DEMO_CREDENTIALS`, the login-page "DEMO" box, and `DUMMY_OTP`.
3. **Real payments (Razorpay).** Add a **server route** (Edge Function / API) to create orders and verify the payment signature. The frontend only calls that route. **Never put payment secrets in frontend code** (§11).
4. **Persist data.** Move cart/order/loyalty state off the in-memory mock into the database so behaviour is consistent across devices and sessions.

### 6.2 Multi-tenant & branding
5. **Per-business brand color.** `Business.brandColor` exists in the type; wire it into `ThemeProvider` so each business overrides the brand token at runtime (spec §13 intent).
6. **Real logo assets.** The spec calls for a logo set (dark/orange main, round badge for stickers, bold yellow for banners). The repo currently ships a single placeholder `public/logo.jpg` plus a remote `BRAND_BADGE` in `images.ts` — replace with the final asset set.

### 6.3 Quality, testing & ops
7. **Automated tests** — none exist yet. Add unit tests (services, `formatINR`, loyalty rules) and end-to-end tests (Playwright/Cypress) for the acceptance scenarios in §15.
8. **CI/CD** — wire `npm run build` + tests into GitHub Actions; deploy to Vercel/Netlify, and move configuration into environment variables.
9. **Deeper accessibility pass** — a manual audit (screen reader, focus order, color contrast in both themes) and a real 360px device check.
10. **Error monitoring / analytics** — add an error reporter and basic product analytics.

### 6.4 Known demo limitations (to be aware of, not necessarily "to fix")
- The mock DB is **in-memory**: a page refresh resets all data; **state is not shared between browser tabs**.
- QR images are rendered by the live `api.qrserver.com` service — they need internet access.
- QR codes encode the current origin (`localhost`), so they are **not scannable from a phone** unless the dev server is exposed on the LAN (`npm run dev -- --host`).
- No offline support / no PWA.

### 6.5 Explicitly out of scope for now
- SMS / WhatsApp notifications and real OTP delivery.
- Hardware printing integration for kitchen tickets.
- Native mobile apps.

---

## 7. Acceptance checklist status (§15)

| Check | Status |
| --- | --- |
| Every route opens; wrong role redirected / Access denied | ✅ |
| Three dummy logins work and land correctly | ✅ |
| Every page has loading / empty / error states + §12 elements | ✅ |
| Customer pages at 360px; admin at phone/tablet/desktop; light + dark | ✅ (code-level; manual device pass recommended) |
| All money as paise via one `formatINR` | ✅ |
| Cart survives refresh; failed dummy payment keeps cart + retry | ✅ |
| Loyalty scenarios (`9876543210`, `9123456780`, `9000000001`) | ✅ |
| Loyalty settings changes reflect without code changes | ✅ |
| Kitchen simulate / mute / status moves | ✅ |
| Availability on/off + sold-out affect customer menu | ✅ |
| Sales numbers agree with dummy orders | ✅ |
| No secrets in code; demo artifacts clearly marked for removal | ✅ |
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
│  ├─ services/                the §14 services contract (mock implementations)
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

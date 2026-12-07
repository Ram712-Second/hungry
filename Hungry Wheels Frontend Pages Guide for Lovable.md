# Roll & Load: Frontend Specification

Version 2.0, independent of any build tool. Frontend only, with dummy data and dummy logins. The backend (Supabase, Razorpay) is connected later.

## 1. How to Use This Document

1. Give the Build Prompt (section 10) to your builder first: an AI app builder, an AI coding tool or a developer.
2. Then give the rest of this document, or one section at a time, following the build order in section 9.
3. Review each step against the acceptance checklist in section 15 before starting the next one.

## 2. Technical Rules

- Recommended stack: React with TypeScript, Tailwind CSS, shadcn/ui components and React Router. Any equivalent stack is fine, as long as the pages, components, data shapes and rules in this document are followed.
- Forms: react-hook-form with zod validation. Toasts: sonner. Charts: recharts. Icons: lucide-react.
- Customer pages are mobile-first (designed for a 360px phone width). Admin pages are responsive: sidebar on desktop, slide-out menu on mobile.
- Support light and dark mode. Use shadcn design tokens, never hardcoded colors.
- Each business has a brand color. Apply it through a CSS variable set by one ThemeProvider, so branding changes in one place.
- All text in rupees uses one helper, formatINR(paise). Store money as integer paise.
- No page may talk to a backend directly. All data goes through a services layer (src/services), which for now returns dummy data from src/mock with a short artificial delay. Later, only the services layer is replaced with Supabase calls.
- Every page must have loading, empty and error states.
- Folder structure: src/components/ui (shadcn), src/components/shared (reusable), src/components/customer, src/components/admin, src/pages/customer, src/pages/admin, src/pages/super, src/pages/kitchen, src/services, src/mock, src/types, src/lib.

## 3. Dummy Credentials and Data

Show a small 'Demo logins' helper box on the login page that fills these in with one click. This is for the demo only and must be removed when real login is connected.

| Role | Email | Password | Lands on |
| --- | --- | --- | --- |
| Superadmin | superadmin@rollandload.test | Super@123 | /super |
| Owner | owner@rollandload.test | Owner@123 | /admin |
| Kitchen staff | kitchen@rollandload.test | Kitchen@123 | /kitchen |

Customers have no login. Dummy customer phone numbers for testing:

| Phone | Situation |
| --- | --- |
| 9000000001 | New customer, 0 of 7 |
| 9876543210 | 5 of 7 stamps, no reward yet |
| 9123456780 | Has 1 free shawarma reward (expires in 40 days) |

Dummy OTP for any phone: 123456. Dummy payment: the Pay button opens a fake gateway popup with 'Pay successfully' and 'Fail payment' buttons.

Dummy business: Roll & Load (slug roll-and-load), outlet Truck 1 (slug truck1). Dummy menu:

| Item | Category | Price | Counts for loyalty |
| --- | --- | --- | --- |
| Chicken Shawarma | Shawarma | 120 | Yes |
| Paneer Shawarma | Shawarma | 110 | Yes |
| Loaded Fries | Loaded fries | 130 | No |
| Peri Peri Fries | Loaded fries | 100 | No |
| Cold Drink | Drinks | 40 | No |

Also create about 25 dummy orders in different statuses, 2 more dummy businesses (for the superadmin pages), 3 plans (Free, Basic, Pro) and sample audit log entries.

## 4. Route Map

| Route | Page | Who |
| --- | --- | --- |
| /m/:outletSlug | Menu | Customer |
| /m/:outletSlug/checkout | Checkout | Customer |
| /m/:outletSlug/order/:orderId | Order status | Customer |
| /m/:outletSlug/rewards | My loyalty card | Customer |
| /login | Login | Staff, owner, superadmin |
| /kitchen | Kitchen screen | Staff, owner |
| /admin | Dashboard | Owner |
| /admin/orders | Orders | Owner |
| /admin/menu | Menu items | Owner |
| /admin/availability | Today's availability | Owner |
| /admin/loyalty | Loyalty settings | Owner |
| /admin/settings | Business settings | Owner |
| /admin/staff | Staff | Owner |
| /admin/reports | Sales reports | Owner |
| /admin/qr | QR codes | Owner |
| /super | Platform dashboard | Superadmin |
| /super/businesses | Businesses list | Superadmin |
| /super/businesses/:id | Business detail | Superadmin |
| /super/plans | Plans | Superadmin |
| /super/subscriptions | Subscriptions | Superadmin |
| /super/audit | Audit logs | Superadmin |
| /terms, /privacy, \* | Terms, privacy, not found | Everyone |

Use a RoleGuard component: wrong role is redirected to /login, and logged-in users who open a page above their role see an 'Access denied' screen.

## 5. Reusable Components

Build these once and reuse everywhere. Put them in src/components/shared unless noted.

| Component | Purpose |
| --- | --- |
| ThemeProvider | Applies the business brand color and dark mode |
| RoleGuard | Protects routes by role |
| PageHeader | Title, subtitle and action buttons |
| AdminLayout | Sidebar, top bar, mobile menu, user menu |
| CustomerShell | Mobile layout with business logo header and cart button |
| StatCard | Number, label and small trend, for dashboards |
| ChartCard | Card wrapping a recharts chart with title and date filter |
| DataTable | shadcn table with search, filters, sorting, pagination, row actions |
| StatusBadge | Colored badge for order, business and reward status |
| EmptyState, ErrorState, LoadingSkeleton | Standard states for every page |
| ConfirmDialog | Reusable 'Are you sure?' popup |
| FormField | Label, input, hint and error message wrapper |
| PhoneInput | 10 digit Indian number with +91 prefix and validation |
| OtpInput | 6 box code entry |
| PriceText | Shows rupees using formatINR |
| ToggleRow | Label, description and switch, used heavily in settings |
| SettingsSection | Card with heading, description and Save button |
| ImageUpload | Dummy upload that previews the chosen image |
| MenuItemCard (customer) | Photo, name, price, add button or quantity stepper, sold-out state |
| QuantityStepper | Minus, number, plus |
| CartSheet (customer) | Bottom sheet with cart lines and total |
| LoyaltyBanner (customer) | Offer text from settings, for example 'Buy 7 shawarmas, get the 8th free' |
| StampCard (customer) | 7 circles, filled for stamps earned, with a gift circle at the end |
| TokenBadge (customer) | Large token number display |
| OrderTimeline (customer) | Paid, Preparing, Ready, Collected steps |
| OrderCard (kitchen) | Token, items, time waiting, status buttons |
| QRCodeCard (admin) | QR image, outlet name, download and print buttons |
| MockGatewayDialog | Fake payment popup for the demo |

## 6. Customer Pages (no login, mobile-first)

### 6.1 Menu page: /m/:outletSlug

This is the page that opens when a customer scans the QR code.

- Header: business logo, name and outlet name. Show a 'Closed right now' banner if the outlet is not accepting orders.
- LoyaltyBanner below the header, with a 'Check my free shawarma' button that opens a small box to enter a phone number and shows progress.
- Category tabs (Shawarma, Loaded fries, Drinks) that stay at the top while scrolling.
- List of MenuItemCard for today's available items only. Sold-out items show greyed out with a 'Sold out' label. Items not available today are hidden.
- Floating bottom bar when the cart has items: 'View cart, 3 items, total 360' which opens CartSheet.
- If the saved phone number is found in the browser, show 'Welcome back! 4 of 7 done' automatically.
- States: loading skeleton cards, empty message 'Menu not set for today', error with retry.

### 6.2 Cart (CartSheet, opened from the menu page)

- Lines with QuantityStepper and remove option.
- Subtotal and total.
- Small note: 'Pickup at the counter'.
- 'Continue to checkout' button. Disabled when the cart is empty.
- Cart is saved in the browser so a refresh does not lose it.

### 6.3 Checkout page: /m/:outletSlug/checkout

- Order summary (read-only lines).
- Form: name and PhoneInput (auto-filled from browser if known). Validation with clear messages.
- After the phone number is entered, show loyalty progress: 'This order takes you to 4 of 7'. Show the 2 per day rule: 'Only 2 shawarmas per day count toward your card'.
- If the phone has an available reward, show a card: 'You have a free shawarma! Use it on this order', with a dropdown to pick which shawarma is free. When used, that line becomes 0 and the total drops. A free shawarma does not earn stamps.
- Optional OTP step shown only when redeeming a reward (dummy OTP 123456).
- 'Pay now' button with the total. Opens MockGatewayDialog. Success goes to the order status page; failure shows 'Payment failed, try again' and keeps the cart.
- Terms and privacy links at the bottom.

### 6.4 Order status page: /m/:outletSlug/order/:orderId

- Big TokenBadge ('Your token: 24').
- OrderTimeline showing live status. In the demo, auto-advance status every few seconds so it can be shown.
- Order lines, total, and paid time.
- Loyalty result after payment: 'You earned 2 stamps. 5 of 7 done' with the StampCard. If a reward was earned: celebration message 'You earned a free shawarma! Valid until 12 Feb'.
- Message when Ready: 'Your order is ready, please collect at the counter'.
- Link back to the menu to order again.

### 6.5 My loyalty card: /m/:outletSlug/rewards

- PhoneInput to look up the card (OTP is not needed just to view progress).
- StampCard with progress, plus the rule text (7 shawarmas, 2 per day, reward valid 60 days).
- List of rewards with status: available (with expiry date), used, expired.
- Recent order history for that phone, last 10 orders.

## 7. Staff and Admin Pages

### 7.1 Login: /login

- Email and password form with show password option and validation. A friendly error for wrong details.
- Demo logins helper box (section 3).
- After login, redirect by role: superadmin to /super, owner to /admin, staff to /kitchen.
- 'Forgot password' shows a dummy 'Link sent' message.

### 7.2 Kitchen screen: /kitchen (tablet, landscape)

- Full-screen board with three columns: New (paid), Preparing, Ready.
- OrderCard shows token (large), items with quantities, free-reward marker, and minutes waiting (turns red after 10 minutes).
- One-tap buttons: Start, Ready, Collected. Cards move columns.
- Sound alert when a new order arrives (a toggle to mute, and a test sound button, because browsers need a tap first).
- Dummy: a 'Simulate new order' button adds a fake paid order.
- Top bar: outlet name, 'Accepting orders' switch, and clock.

### 7.3 Owner dashboard: /admin

- StatCards: today's orders, today's sales, shawarmas sold, free rewards redeemed today.
- ChartCard: sales for the last 7 days; second chart: top selling items.
- Table of the latest 5 orders with a link to all orders.
- Quick actions: 'Set today's menu', 'Open or close ordering'.

### 7.4 Orders: /admin/orders

- DataTable with token, time, customer phone, items, total, status. Filters for date, status and search by phone or token.
- Row click opens a side sheet with full order detail and timeline.
- Actions: cancel, mark refunded (with ConfirmDialog). Export to CSV button (dummy).

### 7.5 Menu items: /admin/menu

- DataTable of items with photo, category, price, 'counts for loyalty' flag and active switch.
- Add and edit in a dialog form: name, description, category, price, ImageUpload, counts for loyalty, active.
- Category manager: add, rename, reorder.

### 7.6 Today's availability: /admin/availability

The page the owner uses every morning.

- Date shown at the top. List of all active items, each with an 'Available today' switch and a 'Sold out' switch.
- Buttons: 'Copy yesterday's menu', 'Select all', 'Clear all'.
- A live preview panel showing how the customer menu will look.
- Save button with a success toast.

### 7.7 Loyalty settings: /admin/loyalty

- Master switch to turn loyalty on or off.
- Fields: target (default 7), daily cap (default 2), reward expiry in days (default 60, or never), who can be free (any loyalty item, cheapest only, or selected items), free items earn stamps (default off), require OTP on redeem (default off).
- Live preview of the customer banner and StampCard as values change.
- Plain language summary: 'Customers get 1 free item after 7 items, up to 2 per day count. Rewards last 60 days.'
- ConfirmDialog before saving, explaining that the change applies from now on and earned rewards keep their old expiry.
- Small 'Change history' table (who, when, old value, new value).
- Validation limits: target 2 to 50, daily cap 1 to 10, expiry 1 to 365 days.

### 7.8 Business settings: /admin/settings

Built from SettingsSection cards:

- Profile and branding: name, logo, brand color picker with live preview, welcome message.
- Ordering: accepting orders switch, opening hours per day, unpaid-order timeout in minutes, pickup instructions text.
- Payments: Razorpay key id and secret fields. After saving, the secret shows as dots and is never displayed again. 'Test connection' button (dummy success).
- Notifications: sound alert and optional SMS (disabled, 'coming soon').
- Danger zone: pause the business (ConfirmDialog).

### 7.9 Staff: /admin/staff

- DataTable of staff (name, email, role, status). Add staff dialog, change role, deactivate, reset password (dummy).

### 7.10 Reports: /admin/reports

- Date range picker (today, 7 days, 30 days, custom).
- Charts: sales per day, orders per hour (to find rush times), item-wise sales, payment methods.
- Loyalty report: stamps given, rewards earned, rewards redeemed, rewards expired.
- Export buttons (dummy).

### 7.11 QR codes: /admin/qr

- One QRCodeCard per outlet with the menu URL, download as image and print buttons.
- Print layout with the business name, 'Scan to order' and the loyalty offer text.
- Outlet management: add or edit outlet name and slug.

## 8. Superadmin Pages

### 8.1 Platform dashboard: /super

- StatCards: total businesses, active outlets, orders today, platform sales, monthly subscription income.
- Charts: new businesses per month, orders per day across the platform.
- Lists: businesses awaiting approval, subscriptions ending soon.

### 8.2 Businesses: /super/businesses

- DataTable: name, owner, plan, status (pending, active, suspended), outlets, created date. Filters and search.
- Actions: Add business (dialog), approve, suspend, delete (ConfirmDialog), 'View as owner' (dummy).

### 8.3 Business detail: /super/businesses/:id

- Header with name, status badge and action buttons.
- Tabs: Overview (stats), Plan and billing, Feature flags (switches such as loyalty, custom branding, reports), Settings snapshot (read-only copy of owner settings, with an override option), Activity.

### 8.4 Plans: /super/plans

- Cards for Free, Basic, Pro with price, outlet limit and feature list. Edit plan dialog.

### 8.5 Subscriptions: /super/subscriptions

- DataTable: business, plan, status (trial, active, overdue, cancelled), renewal date. Actions: change plan, extend trial, mark paid (dummy).

### 8.6 Audit logs: /super/audit

- DataTable of who did what and when, with filters for business, user and action type. Row click shows details.

## 9. Build Order

1. Project setup, theme, shared components, mock data and services layer, login with role guard.
2. Customer pages: menu, cart, checkout with mock payment, order status, loyalty card.
3. Kitchen screen.
4. Owner pages: dashboard, orders, menu, availability.
5. Owner pages: loyalty settings, business settings, staff, reports, QR codes.
6. Superadmin pages.
7. Polish: loading and empty states, responsive checks, accessibility, 404, terms and privacy.

## 10. Build Prompt

```
Build the frontend of 'Roll & Load', a multi-tenant QR food-ordering platform for food trucks in India, using React, TypeScript, Tailwind CSS and shadcn/ui, with React Router. Frontend only: use dummy data and dummy logins; do not connect a backend yet.

Rules: customer pages are mobile-first and need no login (customers are identified by phone number); admin pages are responsive with a sidebar. Create small reusable components in src/components/shared and reuse them on every page instead of repeating markup. Put all data access in a src/services layer that returns dummy data from src/mock with a short delay, so a real backend can replace it later without touching the pages. Use one ThemeProvider for the business brand color and light and dark mode. Store money as integer paise and show it with one formatINR helper. Every page needs loading, empty and error states. Use react-hook-form with zod for forms and sonner for toasts.

Follow the attached document exactly for the routes, dummy credentials, dummy data, reusable components, and the detail of every page. Build in the order given in the document, one step at a time, and wait for my approval before starting the next step. Do not invent extra features. If something is unclear, ask me first.
```

## 11. Notes for Later

- The demo logins and dummy OTP must be removed when real authentication is connected.
- The mock services layer is replaced with Supabase calls and a server route for Razorpay. Use the database design document for that step.
- Never put payment secrets in frontend code.

## 12. Page-by-Page Element Checklist (with sales)

For every page, build exactly the elements below. The last column lists the sales information to show on that page. All sales numbers use dummy data and the formatINR helper. Add this section to the prompt as: 'Every page must contain all the elements listed in section 12.'

### Customer pages

| Page | Elements on the page | Sales information shown |
| --- | --- | --- |
| Menu /m/:outletSlug | Logo and outlet name, open or closed banner, loyalty banner, 'Check my free shawarma' box, category tabs, item cards (photo, name, description, veg or non-veg mark, price, add button, sold-out label), floating cart bar | Item price, 'Best seller today' badge on top 2 items, cart item count and total |
| Cart sheet | Item lines with quantity stepper and remove, pickup note, continue button | Line totals, subtotal, total |
| Checkout | Order summary, name field, phone field, loyalty progress box, free-reward card with item picker, optional OTP box, Pay now button, terms and privacy links | Subtotal, free-reward discount, final total to pay, progress after this order (for example 4 of 7) |
| Order status | Token number, status timeline, order lines, loyalty result and stamp card, ready message, order again button | Bill total, payment status, paid time, stamps earned |
| My loyalty card | Phone field, stamp card, rule text, rewards list with status and expiry, last 10 orders | Total spent so far, number of free shawarmas earned and used |

### Staff and owner pages

| Page | Elements on the page | Sales information shown |
| --- | --- | --- |
| Login | Logo, email, password, show password, login button, forgot password link, demo logins box | None |
| Kitchen screen | Top bar (outlet, accepting orders switch, clock, mute button), three columns New, Preparing, Ready, order cards with action buttons, simulate order button | Value on each order card, footer strip: orders today, sales today |
| Owner dashboard | Stat cards, 7-day chart, top items chart, latest orders table, quick action buttons | Today's sales, orders, average order value, shawarmas sold, best seller, payment method split (UPI, card), free rewards given today and their value |
| Orders | Search, date and status filters, orders table, order detail side sheet, cancel and refund actions, export button | Total of filtered orders, sales per row, refunds total |
| Menu items | Items table, add and edit form, category manager, active switch, loyalty flag | Price, units sold in the last 7 days and sales per item |
| Today's availability | Date, item list with available and sold-out switches, copy yesterday button, live preview, save button | Units sold today per item, sales today per item |
| Loyalty settings | Master switch, target, daily cap, expiry, free item rule, OTP switch, live preview, plain summary, change history | Rewards earned, redeemed, expired and total value given free this month |
| Business settings | Branding card, ordering card, payments card, notifications card, danger zone | Payment connection status and last settlement note (dummy) |
| Staff | Staff table, add dialog, role change, deactivate, reset password | Orders handled per staff member today (dummy) |
| Reports | Date range picker, sales chart, orders per hour chart, item-wise sales, payment methods, loyalty report, export buttons | Everything: total sales, orders, average order value, top and bottom items, busiest hours, comparison with the previous period |
| QR codes | QR card per outlet, download and print buttons, print layout, outlet add and edit | QR scans versus orders placed (dummy) |

### Superadmin pages

| Page | Elements on the page | Sales information shown |
| --- | --- | --- |
| Platform dashboard | Stat cards, two charts, pending approvals list, ending subscriptions list | Total sales across all businesses, platform orders today, monthly subscription income, top 5 businesses by sales |
| Businesses | Table with search and filters, add dialog, approve, suspend, delete, view as owner | Sales this month per business, orders per business |
| Business detail | Header and status badge, tabs (overview, plan and billing, feature flags, settings snapshot, activity) | Business sales trend, orders, subscription amount and payment history |
| Plans | Plan cards, edit plan dialog | Price per plan, number of businesses on each plan |
| Subscriptions | Table, change plan, extend trial, mark paid | Amount due, amount paid, overdue total |
| Audit logs | Filters, logs table, detail view | None |

### Shared on every page

- Loading skeleton, empty state and error state
- Toast messages for success and failure
- Mobile layout checked at 360px width
- Light and dark mode
- Page title and short help text at the top

## 13. Brand and Design Tokens

The brand is Roll & Load, tagline 'Shawarma · Loaded fries'. Use these tokens in one place (CSS variables or the theme file) so a business can override the brand color later.

| Token | Value | Use |
| --- | --- | --- |
| Primary (orange) | #F26B1D | Buttons, links, active states, brand color |
| Accent (yellow) | #FFD23F | Highlights, stamps, badges, best-seller tag |
| Deep red | #B5231A | Alerts, destructive actions, badge backgrounds |
| Dark brown | #1F1A17 | Dark backgrounds, text on yellow |
| Cream | #FFF3DC | Light backgrounds, text on dark |

- Status colors: New (paid) orange, Preparing yellow, Ready green, Collected grey, Cancelled and refunded red.
- Typography: Poppins for headings and prices (fall back to system sans-serif), 16px minimum for body text and form inputs on customer pages.
- Shape and spacing: 8px spacing grid, 12px radius on cards, 8px on buttons, minimum 44px touch targets on customer and kitchen pages.
- Logo: use the downloaded SVG logo files (dark and orange as main, round badge for stickers, bold yellow for banners). Header shows the logo icon and wordmark.
- Microcopy: short and friendly, for example 'Your token: 24', 'Ready! Please collect at the counter'.
- Both light and dark mode must meet readable contrast.

## 14. Data Shapes and Services Contract

All pages read and write data only through these services. For now they return dummy data from a mock folder with a short delay. A real backend later replaces only the service implementations, never the pages.

### Data shapes

```ts
Business { id, name, slug, logoUrl, brandColor, status: 'pending'|'active'|'suspended', planId }
Outlet { id, businessId, name, slug, address, isOpen }
MenuItem { id, businessId, categoryId, name, description, pricePaise, imageUrl, isVeg, countsForLoyalty, isActive }
DailyAvailability { outletId, itemId, date, isAvailable, isSoldOut }
Customer { id, businessId, phone, name }
Order { id, outletId, customerId, orderDate, tokenNumber, status: 'pending_payment'|'paid'|'preparing'|'ready'|'collected'|'cancelled'|'refunded', subtotalPaise, discountPaise, totalPaise, paidAt, items: OrderItem[] }
OrderItem { itemId, nameSnapshot, unitPricePaise, quantity, isFreeReward, countsForLoyalty }
LoyaltySettings { enabled, target (7), dailyCap (2), rewardExpiryDays (60 or null), rewardScope: 'any_loyalty_item'|'cheapest_only'|'selected_items', freeItemsEarnStamps (false), requireOtpOnRedeem (false) }
LoyaltyAccount { customerId, stampsCurrent, stampsAddedToday }
LoyaltyReward { id, customerId, earnedAt, expiresAt, status: 'available'|'reserved'|'redeemed'|'expired' }
Plan { id, name, pricePaiseMonthly, maxOutlets, features }
Subscription { businessId, planId, status: 'trial'|'active'|'overdue'|'cancelled', renewsOn }
StaffUser { id, name, email, role: 'superadmin'|'owner'|'staff', active }
AuditLog { id, actor, action, businessId, at, details }
```

### Service functions

| Service | Functions | Used by |
| --- | --- | --- |
| authService | login(email, password), logout(), currentUser() | Login, RoleGuard |
| menuService | getMenu(outletSlug), getItems(), saveItem(item), getAvailability(date), saveAvailability(rows) | Menu page, menu items, availability |
| orderService | createOrder(cart, customer), payOrder(orderId, success), getOrder(id), listOrders(filters), updateStatus(id, status), cancelOrder(id) | Checkout, status, kitchen, orders |
| loyaltyService | lookup(phone), previewOrder(phone, cart), listRewards(phone), getSettings(), saveSettings(settings) | Menu box, checkout, rewards page, loyalty settings |
| reportService | getDashboard(range), getSalesReport(range) | Owner dashboard, reports |
| businessService | getSettings(), saveSettings(), listStaff(), saveStaff(), listOutlets() | Settings, staff, QR codes |
| superService | listBusinesses(), saveBusiness(), listPlans(), listSubscriptions(), listAuditLogs(), platformStats() | Superadmin pages |

### Loyalty preview rule (used on checkout and order status)

1. Count the shawarmas in the cart that count for loyalty and are not free rewards. Call it q.
2. Stamps to add = the smaller of q and (daily cap minus stamps already added today).
3. New progress = current stamps plus stamps to add. If it reaches the target (7), a reward is earned and progress restarts with the remainder.
4. A reward expires after the configured days (default 60) from the day it is earned.
5. Using a reward makes one shawarma free (price 0). That free shawarma adds no stamps.
6. All numbers (7, 2, 60) must come from LoyaltySettings, never be hardcoded.

## 15. Acceptance Checklist

A step is finished only when every point that applies passes.

- Every route in section 4 opens, and the wrong role is redirected or sees 'Access denied'.
- The three dummy logins work and land on the correct page.
- Every page has loading, empty and error states, and the elements listed in section 12.
- Customer pages work at 360px width. Admin pages work on phone, tablet and desktop. Light and dark mode both look right.
- All money is stored as paise and shown with one formatINR helper.
- Cart survives a page refresh. A failed dummy payment keeps the cart and shows a retry message.
- Loyalty tests with dummy data: phone 9876543210 (5 of 7) buys 2 shawarmas and reaches 7, earns a reward and restarts. The same phone buying 4 shawarmas in one day only gains 2 stamps. Phone 9123456780 sees a free-shawarma card, using it makes one shawarma free, and that free shawarma adds no stamps. Phone 9000000001 starts at 0 of 7.
- Changing loyalty settings (for example target 5, daily cap 3) changes the banner, stamp card and checkout preview without code changes.
- Kitchen screen: 'Simulate new order' adds a card, status buttons move it between columns, and the sound alert can be muted.
- Owner availability: items switched off or sold out disappear or grey out on the customer menu.
- Sales numbers on dashboards and reports agree with the dummy orders.
- No secret, key or real credential appears anywhere in the code. The demo login box and dummy OTP are clearly marked for removal before launch.
- Reusable components are used instead of repeated markup, and pages call only the services in section 14.

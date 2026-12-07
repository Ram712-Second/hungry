import type {
  AuditLog,
  Business,
  BusinessSettings,
  Category,
  Customer,
  DailyAvailability,
  LoyaltyAccount,
  LoyaltyChangeLog,
  LoyaltyReward,
  LoyaltySettings,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  Outlet,
  PaymentMethod,
  Plan,
  StaffUser,
  Subscription,
} from "@/types";
import { addDays, todayISO } from "@/lib/helpers";
import { BRAND_BADGE, menuImage } from "./images";

/* -------------------------------------------------------------------------- */
/* Deterministic pseudo-random so the demo numbers stay stable between loads. */
/* -------------------------------------------------------------------------- */

function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(20261207);
const randInt = (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;
const pick = <T>(arr: readonly T[]): T => arr[randInt(0, arr.length - 1)];

function dateAt(offsetDays: number, hour: number, minute: number): Date {
  const d = addDays(new Date(), offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d;
}

export interface Seed {
  businesses: Business[];
  outlets: Outlet[];
  categories: Category[];
  menuItems: MenuItem[];
  availability: DailyAvailability[];
  customers: Customer[];
  orders: Order[];
  loyaltyAccounts: LoyaltyAccount[];
  loyaltyRewards: LoyaltyReward[];
  loyaltySettings: LoyaltySettings;
  loyaltyChangeLog: LoyaltyChangeLog[];
  plans: Plan[];
  subscriptions: Subscription[];
  staff: StaffUser[];
  auditLogs: AuditLog[];
  businessSettings: BusinessSettings[];
}

const BD = {
  roll: "b_roll",
  wrap: "b_wrap",
  taco: "b_taco",
  biryani: "b_biryani",
};

/* ------------------------------- Businesses ------------------------------- */

const businesses: Business[] = [
  {
    id: BD.roll,
    name: "Roll & Load",
    slug: "roll-and-load",
    logoUrl: BRAND_BADGE,
    brandColor: "#F26B1D",
    status: "active",
    planId: "plan_pro",
    highlight: "Shawarma · Loaded fries",
    createdAt: addDays(new Date(), -210).toISOString(),
    featureFlags: { loyalty: true, customBranding: true, reports: true },
  },
  {
    id: BD.wrap,
    name: "Wrap Republic",
    slug: "wrap-republic",
    logoUrl: menuImage("flat vector round badge logo for a wrap kiosk called Wrap Republic, green and cream, minimal sticker", "square"),
    brandColor: "#2E7D32",
    status: "active",
    planId: "plan_basic",
    highlight: "Wraps · Rolls",
    createdAt: addDays(new Date(), -95).toISOString(),
    featureFlags: { loyalty: true, customBranding: false, reports: true },
  },
  {
    id: BD.taco,
    name: "Taco Loco",
    slug: "taco-loco",
    logoUrl: menuImage("flat vector round badge logo for a taco cart called Taco Loco, red and yellow, minimal sticker", "square"),
    brandColor: "#B5231A",
    status: "suspended",
    planId: "plan_free",
    highlight: "Tacos · Nachos",
    createdAt: addDays(new Date(), -40).toISOString(),
    featureFlags: { loyalty: false, customBranding: false, reports: false },
  },
  {
    id: BD.biryani,
    name: "Biryani Junction",
    slug: "biryani-junction",
    logoUrl: menuImage("flat vector round badge logo for a biryani truck called Biryani Junction, deep purple and gold, minimal sticker", "square"),
    brandColor: "#6A1B9A",
    status: "pending",
    planId: "plan_free",
    highlight: "Dum biryani",
    createdAt: addDays(new Date(), -3).toISOString(),
    featureFlags: { loyalty: false, customBranding: false, reports: false },
  },
];

/* --------------------------------- Outlets -------------------------------- */

const outlets: Outlet[] = [
  { id: "o_truck1", businessId: BD.roll, name: "Truck 1", slug: "truck1", address: "Opp. Metro Gate 3, Sector 21, Gurugram", isOpen: true },
  { id: "o_truck2", businessId: BD.roll, name: "Truck 2", slug: "truck2", address: "Cyber Hub Parking, DLF Phase 2, Gurugram", isOpen: true },
  { id: "o_kiosk", businessId: BD.wrap, name: "Main Kiosk", slug: "main-kiosk", address: "Ambience Mall Food Court, Gurugram", isOpen: true },
  { id: "o_cart", businessId: BD.taco, name: "Night Cart", slug: "night-cart", address: "Sector 29 Market, Gurugram", isOpen: false },
];

/* ------------------------------- Categories ------------------------------- */

const categories: Category[] = [
  { id: "cat_shawarma", businessId: BD.roll, name: "Shawarma", sort: 1 },
  { id: "cat_fries", businessId: BD.roll, name: "Loaded fries", sort: 2 },
  { id: "cat_drinks", businessId: BD.roll, name: "Drinks", sort: 3 },
  { id: "cat_wraps", businessId: BD.wrap, name: "Wraps", sort: 1 },
  { id: "cat_sides", businessId: BD.wrap, name: "Sides", sort: 2 },
];

/* ------------------------------- Menu items ------------------------------- */

const menuItems: MenuItem[] = [
  {
    id: "i_chicken",
    businessId: BD.roll,
    categoryId: "cat_shawarma",
    name: "Chicken Shawarma",
    description: "Juicy grilled chicken, garlic sauce and pickled onions, wrapped fresh.",
    pricePaise: 12000,
    imageUrl: menuImage("appetizing grilled chicken shawarma wrap cut open on a food truck counter, warm light, food photography"),
    isVeg: false,
    countsForLoyalty: true,
    isActive: true,
  },
  {
    id: "i_paneer",
    businessId: BD.roll,
    categoryId: "cat_shawarma",
    name: "Paneer Shawarma",
    description: "Tandoori paneer, mint chutney and crunchy slaw.",
    pricePaise: 11000,
    imageUrl: menuImage("paneer shawarma wrap with mint chutney on a rustic board, indian street food, food photography"),
    isVeg: true,
    countsForLoyalty: true,
    isActive: true,
  },
  {
    id: "i_loaded",
    businessId: BD.roll,
    categoryId: "cat_fries",
    name: "Loaded Fries",
    description: "Fries loaded with cheese, jalapeños and our house sauce.",
    pricePaise: 13000,
    imageUrl: menuImage("loaded cheese fries with jalapenos in a paper tray, street food, food photography"),
    isVeg: true,
    countsForLoyalty: false,
    isActive: true,
  },
  {
    id: "i_peri",
    businessId: BD.roll,
    categoryId: "cat_fries",
    name: "Peri Peri Fries",
    description: "Crispy fries tossed in peri peri masala.",
    pricePaise: 10000,
    imageUrl: menuImage("peri peri masala french fries in a paper cone, indian street food, food photography"),
    isVeg: true,
    countsForLoyalty: false,
    isActive: true,
  },
  {
    id: "i_drink",
    businessId: BD.roll,
    categoryId: "cat_drinks",
    name: "Cold Drink",
    description: "Chilled soft drink, 300 ml.",
    pricePaise: 4000,
    imageUrl: menuImage("chilled cola soft drink cup with ice on a truck counter, food photography"),
    isVeg: true,
    countsForLoyalty: false,
    isActive: true,
  },
  // Wrap Republic items (kept minimal, other businesses are for superadmin views)
  {
    id: "i_wrap1",
    businessId: BD.wrap,
    categoryId: "cat_wraps",
    name: "Veg Wrap",
    description: "Grilled veg patty wrap with mint mayo.",
    pricePaise: 9000,
    imageUrl: menuImage("grilled vegetable wrap cut in half, street food, food photography"),
    isVeg: true,
    countsForLoyalty: true,
    isActive: true,
  },
  {
    id: "i_wrap2",
    businessId: BD.wrap,
    categoryId: "cat_sides",
    name: "Masala Fries",
    description: "Fries with tangy masala.",
    pricePaise: 8000,
    imageUrl: menuImage("masala french fries sprinkled with spices, street food, food photography"),
    isVeg: true,
    countsForLoyalty: false,
    isActive: true,
  },
];

/* -------------------------------- Customers ------------------------------- */

const customers: Customer[] = [
  { id: "c_new", businessId: BD.roll, phone: "9000000001", name: "Aarav" },
  { id: "c_priya", businessId: BD.roll, phone: "9876543210", name: "Priya" },
  { id: "c_rahul", businessId: BD.roll, phone: "9123456780", name: "Rahul" },
  { id: "c_sneha", businessId: BD.roll, phone: "9988776655", name: "Sneha" },
  { id: "c_vikram", businessId: BD.roll, phone: "9871234560", name: "Vikram" },
  { id: "c_nisha", businessId: BD.roll, phone: "9812345670", name: "Nisha" },
  { id: "c_arjun", businessId: BD.roll, phone: "9900112233", name: "Arjun" },
  { id: "c_kavya", businessId: BD.roll, phone: "9765001234", name: "Kavya" },
  { id: "c_sameer", businessId: BD.roll, phone: "9654321087", name: "Sameer" },
  { id: "c_w1", businessId: BD.wrap, phone: "9001122334", name: "Dev" },
  { id: "c_w2", businessId: BD.wrap, phone: "9001122335", name: "Riya" },
];

/* ------------------------------- Plan / subs ------------------------------ */

const plans: Plan[] = [
  {
    id: "plan_free",
    name: "Free",
    pricePaiseMonthly: 0,
    maxOutlets: 1,
    features: ["1 outlet", "QR ordering", "Basic sales report"],
  },
  {
    id: "plan_basic",
    name: "Basic",
    pricePaiseMonthly: 49900,
    maxOutlets: 3,
    features: ["Up to 3 outlets", "Loyalty program", "Sales reports", "Email support"],
  },
  {
    id: "plan_pro",
    name: "Pro",
    pricePaiseMonthly: 99900,
    maxOutlets: null,
    features: [
      "Unlimited outlets",
      "Loyalty + custom rules",
      "Advanced reports",
      "Priority support",
    ],
  },
];

const subscriptions: Subscription[] = [
  { businessId: BD.roll, planId: "plan_pro", status: "active", renewsOn: addDays(new Date(), 22).toISOString(), amountDuePaise: 99900, amountPaidPaise: 99900 },
  { businessId: BD.wrap, planId: "plan_basic", status: "active", renewsOn: addDays(new Date(), 5).toISOString(), amountDuePaise: 49900, amountPaidPaise: 49900 },
  { businessId: BD.taco, planId: "plan_free", status: "trial", renewsOn: addDays(new Date(), 6).toISOString(), amountDuePaise: 0, amountPaidPaise: 0 },
  { businessId: BD.biryani, planId: "plan_basic", status: "overdue", renewsOn: addDays(new Date(), -4).toISOString(), amountDuePaise: 49900, amountPaidPaise: 0 },
];

/* ----------------------------------- Staff -------------------------------- */

const staff: StaffUser[] = [
  { id: "s_super", name: "Meera Nair", email: "superadmin@rollandload.test", role: "superadmin", active: true, businessId: null },
  { id: "s_owner", name: "Rohit Sharma", email: "owner@rollandload.test", role: "owner", active: true, businessId: BD.roll },
  { id: "s_kitchen", name: "Imran Khan", email: "kitchen@rollandload.test", role: "staff", active: true, businessId: BD.roll },
  { id: "s_staff2", name: "Sunita Rao", email: "sunita@rollandload.test", role: "staff", active: true, businessId: BD.roll },
  { id: "s_staff3", name: "Farhan Ali", email: "farhan@rollandload.test", role: "staff", active: false, businessId: BD.roll },
  { id: "s_wrap", name: "Divya Menon", email: "divya@wraprepublic.test", role: "owner", active: true, businessId: BD.wrap },
  { id: "s_taco", name: "Karan Bedi", email: "karan@tacoloco.test", role: "owner", active: true, businessId: BD.taco },
];

/* ------------------------------- Loyalty data ------------------------------ */

const loyaltySettingsSeed: LoyaltySettings = {
  enabled: true,
  target: 7,
  dailyCap: 2,
  rewardExpiryDays: 60,
  rewardScope: "any_loyalty_item",
  freeItemsEarnStamps: false,
  requireOtpOnRedeem: false,
};

const loyaltyAccounts: LoyaltyAccount[] = [
  { customerId: "c_new", stampsCurrent: 0, stampsAddedToday: 0, lifetimeStamps: 0, rewardsEarned: 0, rewardsUsed: 0, totalSpentPaise: 0 },
  { customerId: "c_priya", stampsCurrent: 5, stampsAddedToday: 0, lifetimeStamps: 12, rewardsEarned: 1, rewardsUsed: 0, totalSpentPaise: 168000 },
  { customerId: "c_rahul", stampsCurrent: 3, stampsAddedToday: 0, lifetimeStamps: 19, rewardsEarned: 1, rewardsUsed: 0, totalSpentPaise: 246000 },
  { customerId: "c_sneha", stampsCurrent: 1, stampsAddedToday: 0, lifetimeStamps: 8, rewardsEarned: 1, rewardsUsed: 1, totalSpentPaise: 132000 },
  { customerId: "c_vikram", stampsCurrent: 6, stampsAddedToday: 0, lifetimeStamps: 20, rewardsEarned: 2, rewardsUsed: 0, totalSpentPaise: 288000 },
  { customerId: "c_nisha", stampsCurrent: 4, stampsAddedToday: 1, lifetimeStamps: 4, rewardsEarned: 0, rewardsUsed: 0, totalSpentPaise: 60000 },
  { customerId: "c_arjun", stampsCurrent: 2, stampsAddedToday: 0, lifetimeStamps: 9, rewardsEarned: 1, rewardsUsed: 1, totalSpentPaise: 144000 },
  { customerId: "c_kavya", stampsCurrent: 0, stampsAddedToday: 0, lifetimeStamps: 3, rewardsEarned: 0, rewardsUsed: 0, totalSpentPaise: 48000 },
  { customerId: "c_sameer", stampsCurrent: 6, stampsAddedToday: 2, lifetimeStamps: 6, rewardsEarned: 0, rewardsUsed: 0, totalSpentPaise: 96000 },
  { customerId: "c_w1", stampsCurrent: 1, stampsAddedToday: 0, lifetimeStamps: 1, rewardsEarned: 0, rewardsUsed: 0, totalSpentPaise: 18000 },
  { customerId: "c_w2", stampsCurrent: 3, stampsAddedToday: 0, lifetimeStamps: 3, rewardsEarned: 0, rewardsUsed: 0, totalSpentPaise: 54000 },
];

const loyaltyRewards: LoyaltyReward[] = [
  {
    id: "r_rahul_available",
    customerId: "c_rahul",
    earnedAt: addDays(new Date(), -20).toISOString(),
    expiresAt: addDays(new Date(), 40).toISOString(),
    status: "available",
  },
  {
    id: "r_vikram_available",
    customerId: "c_vikram",
    earnedAt: addDays(new Date(), -5).toISOString(),
    expiresAt: addDays(new Date(), 55).toISOString(),
    status: "available",
  },
  {
    id: "r_priya_expired",
    customerId: "c_priya",
    earnedAt: addDays(new Date(), -70).toISOString(),
    expiresAt: addDays(new Date(), -10).toISOString(),
    status: "expired",
  },
  {
    id: "r_sneha_redeemed",
    customerId: "c_sneha",
    earnedAt: addDays(new Date(), -30).toISOString(),
    expiresAt: addDays(new Date(), 30).toISOString(),
    status: "redeemed",
  },
  {
    id: "r_arjun_redeemed",
    customerId: "c_arjun",
    earnedAt: addDays(new Date(), -45).toISOString(),
    expiresAt: addDays(new Date(), 15).toISOString(),
    status: "redeemed",
  },
];

const loyaltyChangeLog: LoyaltyChangeLog[] = [
  { id: "lc1", actor: "Rohit Sharma", at: addDays(new Date(), -14).toISOString(), field: "Reward expiry", oldValue: "30 days", newValue: "60 days" },
  { id: "lc2", actor: "Rohit Sharma", at: addDays(new Date(), -30).toISOString(), field: "Daily cap", oldValue: "1", newValue: "2" },
  { id: "lc3", actor: "Meera Nair", at: addDays(new Date(), -52).toISOString(), field: "Target", oldValue: "10", newValue: "7" },
];

/* ---------------------------------- Orders -------------------------------- */

const combos: string[][] = [
  ["i_chicken"],
  ["i_chicken", "i_chicken"],
  ["i_paneer"],
  ["i_chicken", "i_drink"],
  ["i_loaded"],
  ["i_chicken", "i_loaded"],
  ["i_paneer", "i_peri"],
  ["i_chicken", "i_chicken", "i_drink"],
  ["i_peri", "i_drink"],
  ["i_chicken", "i_paneer"],
  ["i_paneer", "i_paneer"],
  ["i_loaded", "i_drink"],
  ["i_chicken", "i_peri"],
];

const b1CustomerIds = ["c_new", "c_priya", "c_rahul", "c_sneha", "c_vikram", "c_nisha", "c_arjun", "c_kavya", "c_sameer"];
const itemById = new Map(menuItems.map((m) => [m.id, m]));

function buildItems(ids: string[]): OrderItem[] {
  return ids.map((id) => {
    const item = itemById.get(id)!;
    return {
      itemId: item.id,
      nameSnapshot: item.name,
      unitPricePaise: item.pricePaise,
      quantity: 1,
      isFreeReward: false,
      countsForLoyalty: item.countsForLoyalty,
    };
  });
}

function orderTotals(items: OrderItem[], discountPaise = 0) {
  const subtotal = items.reduce((sum, i) => sum + i.unitPricePaise * i.quantity, 0);
  return { subtotalPaise: subtotal, discountPaise, totalPaise: subtotal - discountPaise };
}

let orderSeq = 1000;
function nextOrderId() {
  orderSeq += 1;
  return `ord_${orderSeq}`;
}

const orders: Order[] = [];

// --- Today's orders for Truck 1 (varied statuses so the kitchen has work) ---
const todayStatuses: OrderStatus[] = [
  "paid",
  "preparing",
  "ready",
  "paid",
  "collected",
  "preparing",
  "collected",
  "cancelled",
];
const todayHours = [12, 12, 13, 13, 14, 18, 19, 19];
const todayMinutes = [5, 35, 10, 40, 5, 20, 15, 45];

todayStatuses.forEach((status, index) => {
  const items = buildItems(pick(combos));
  const totals = orderTotals(items);
  const createdAt = dateAt(0, todayHours[index], todayMinutes[index]);
  const customerId = pick(b1CustomerIds);
  orders.push({
    id: nextOrderId(),
    outletId: "o_truck1",
    businessId: BD.roll,
    customerId,
    customerName: customers.find((c) => c.id === customerId)!.name,
    customerPhone: customers.find((c) => c.id === customerId)!.phone,
    orderDate: todayISO(createdAt),
    tokenNumber: index + 1,
    status,
    ...totals,
    paymentMethod: pick<PaymentMethod>(["upi", "card"]),
    paidAt: status === "pending_payment" || status === "cancelled" ? null : createdAt.toISOString(),
    createdAt: createdAt.toISOString(),
    items,
  });
});

// --- Previous 6 days for Truck 1 (mostly collected) ---
for (let dayOffset = 1; dayOffset <= 6; dayOffset += 1) {
  const count = dayOffset === 1 ? 5 : randInt(3, 6);
  for (let n = 0; n < count; n += 1) {
    const hour = randInt(11, 21);
    const minute = randInt(0, 59);
    const createdAt = dateAt(-dayOffset, hour, minute);
    const roll = rng();
    const status: OrderStatus = roll < 0.86 ? "collected" : roll < 0.94 ? "cancelled" : "refunded";
    const items = buildItems(pick(combos));
    const totals = orderTotals(items);
    const customerId = pick(b1CustomerIds);
    orders.push({
      id: nextOrderId(),
      outletId: "o_truck1",
      businessId: BD.roll,
      customerId,
      customerName: customers.find((c) => c.id === customerId)!.name,
      customerPhone: customers.find((c) => c.id === customerId)!.phone,
      orderDate: todayISO(createdAt),
      tokenNumber: n + 1,
      status,
      ...totals,
      paymentMethod: pick<PaymentMethod>(["upi", "card"]),
      paidAt: status === "cancelled" ? null : createdAt.toISOString(),
      createdAt: createdAt.toISOString(),
      items,
    });
  }
}

// --- Truck 2 orders (today) ---
for (let n = 0; n < 3; n += 1) {
  const createdAt = dateAt(0, 13 + n, randInt(0, 59));
  const items = buildItems(pick(combos));
  const totals = orderTotals(items);
  const customerId = pick(b1CustomerIds);
  orders.push({
    id: nextOrderId(),
    outletId: "o_truck2",
    businessId: BD.roll,
    customerId,
    customerName: customers.find((c) => c.id === customerId)!.name,
    customerPhone: customers.find((c) => c.id === customerId)!.phone,
    orderDate: todayISO(createdAt),
    tokenNumber: n + 1,
    status: n === 0 ? "preparing" : "collected",
    ...totals,
    paymentMethod: "upi",
    paidAt: createdAt.toISOString(),
    createdAt: createdAt.toISOString(),
    items,
  });
}

// --- Wrap Republic orders (today, few) ---
for (let n = 0; n < 2; n += 1) {
  const createdAt = dateAt(0, 14 + n, randInt(0, 59));
  const items: OrderItem[] = [
    {
      itemId: "i_wrap1",
      nameSnapshot: "Veg Wrap",
      unitPricePaise: 9000,
      quantity: 1,
      isFreeReward: false,
      countsForLoyalty: true,
    },
  ];
  const totals = orderTotals(items);
  const cust = customers.find((c) => c.businessId === BD.wrap)!;
  orders.push({
    id: nextOrderId(),
    outletId: "o_kiosk",
    businessId: BD.wrap,
    customerId: cust.id,
    customerName: cust.name,
    customerPhone: cust.phone,
    orderDate: todayISO(createdAt),
    tokenNumber: n + 1,
    status: "collected",
    ...totals,
    paymentMethod: "card",
    paidAt: createdAt.toISOString(),
    createdAt: createdAt.toISOString(),
    items,
  });
}

/* ----------------------- Derived availability + totals -------------------- */

const today = todayISO();

function soldStats(itemId: string, outletId: string, daysBack: number) {
  const cutoff = addDays(new Date(), -daysBack);
  cutoff.setHours(0, 0, 0, 0);
  let units = 0;
  let sales = 0;
  orders.forEach((o) => {
    if (o.outletId !== outletId) return;
    if (o.status === "cancelled") return;
    if (new Date(o.createdAt).getTime() < cutoff.getTime()) return;
    o.items.forEach((li) => {
      if (li.itemId !== itemId || li.isFreeReward) return;
      units += li.quantity;
      sales += li.unitPricePaise * li.quantity;
    });
  });
  return { units, sales };
}

function soldToday(itemId: string, outletId: string) {
  let units = 0;
  let sales = 0;
  orders.forEach((o) => {
    if (o.outletId !== outletId || o.orderDate !== today) return;
    if (o.status === "cancelled") return;
    o.items.forEach((li) => {
      if (li.itemId !== itemId || li.isFreeReward) return;
      units += li.quantity;
      sales += li.unitPricePaise * li.quantity;
    });
  });
  return { units, sales };
}

// Enrich menu items with 7-day performance numbers
const enrichedMenuItems = menuItems.map((item) => {
  const stats = soldStats(item.id, "o_truck1", 7);
  return { ...item, soldLast7Days: stats.units, salesLast7DaysPaise: stats.sales };
});

// Availability for Truck 1 today: one sold out, one not available
const rollItems = enrichedMenuItems.filter((m) => m.businessId === BD.roll);
const availability: DailyAvailability[] = [];

rollItems.forEach((item) => {
  const stats = soldToday(item.id, "o_truck1");
  availability.push({
    outletId: "o_truck1",
    itemId: item.id,
    date: today,
    isAvailable: item.id !== "i_peri", // Peri Peri Fries hidden today
    isSoldOut: item.id === "i_loaded", // Loaded Fries sold out today
    unitsSoldToday: stats.units,
    salesTodayPaise: stats.sales,
  });
});

enrichedMenuItems
  .filter((m) => m.businessId === BD.wrap)
  .forEach((item) => {
    availability.push({
      outletId: "o_kiosk",
      itemId: item.id,
      date: today,
      isAvailable: true,
      isSoldOut: false,
      unitsSoldToday: soldToday(item.id, "o_kiosk").units,
      salesTodayPaise: soldToday(item.id, "o_kiosk").sales,
    });
  });

/* ------------------------------ Business settings ------------------------- */

const openingHours = [
  { day: "Monday", open: "11:00", close: "22:00", closed: false },
  { day: "Tuesday", open: "11:00", close: "22:00", closed: false },
  { day: "Wednesday", open: "11:00", close: "22:00", closed: false },
  { day: "Thursday", open: "11:00", close: "22:00", closed: false },
  { day: "Friday", open: "11:00", close: "23:30", closed: false },
  { day: "Saturday", open: "11:00", close: "23:30", closed: false },
  { day: "Sunday", open: "12:00", close: "22:00", closed: false },
];

const businessSettings: BusinessSettings[] = [
  {
    businessId: BD.roll,
    name: "Roll & Load",
    logoUrl: BRAND_BADGE,
    brandColor: "#F26B1D",
    welcomeMessage: "Freshly rolled, always loaded. Order at the truck and collect at the counter.",
    acceptingOrders: true,
    openingHours,
    unpaidOrderTimeoutMinutes: 10,
    pickupInstructions: "Pickup at the counter. Show your token number to the staff.",
    razorpayKeyId: "rzp_test_XXXXXXXXXXXXXX",
    razorpaySecretSet: true,
    paymentConnected: true,
    lastSettlementNote: "Last settlement ₹18,240 credited on " + addDays(new Date(), -2).toDateString(),
    notificationSound: true,
    notificationSms: false,
    paused: false,
  },
  {
    businessId: BD.wrap,
    name: "Wrap Republic",
    logoUrl: businesses[1].logoUrl,
    brandColor: "#2E7D32",
    welcomeMessage: "Rolled fresh, every time.",
    acceptingOrders: true,
    openingHours,
    unpaidOrderTimeoutMinutes: 10,
    pickupInstructions: "Collect at the kiosk counter.",
    razorpayKeyId: "rzp_test_YYYYYYYYYYYYYY",
    razorpaySecretSet: false,
    paymentConnected: false,
    lastSettlementNote: "",
    notificationSound: true,
    notificationSms: false,
    paused: false,
  },
];

/* -------------------------------- Audit logs ------------------------------ */

const auditLogs: AuditLog[] = [
  { id: "a1", actor: "Meera Nair", action: "Approved business Biryani Junction", businessId: BD.biryani, at: addDays(new Date(), -1).toISOString(), details: "Status changed from pending to active", actionType: "business" },
  { id: "a2", actor: "Rohit Sharma", action: "Updated loyalty settings", businessId: BD.roll, at: addDays(new Date(), -14).toISOString(), details: "Reward expiry 30 → 60 days", actionType: "loyalty" },
  { id: "a3", actor: "Rohit Sharma", action: "Changed menu price", businessId: BD.roll, at: addDays(new Date(), -9).toISOString(), details: "Chicken Shawarma ₹110 → ₹120", actionType: "menu" },
  { id: "a4", actor: "Meera Nair", action: "Suspended business Taco Loco", businessId: BD.taco, at: addDays(new Date(), -6).toISOString(), details: "Non-payment of subscription", actionType: "business" },
  { id: "a5", actor: "Meera Nair", action: "Changed plan", businessId: BD.wrap, at: addDays(new Date(), -3).toISOString(), details: "Free → Basic", actionType: "billing" },
  { id: "a6", actor: "Rohit Sharma", action: "Marked order refunded", businessId: BD.roll, at: addDays(new Date(), -2).toISOString(), details: "Token 22, reason: wrong item", actionType: "order" },
  { id: "a7", actor: "Imran Khan", action: "Signed in", businessId: BD.roll, at: addDays(new Date(), -0).toISOString(), details: "Kitchen screen on Tablet 1", actionType: "auth" },
  { id: "a8", actor: "Rohit Sharma", action: "Set today's availability", businessId: BD.roll, at: dateAt(0, 10, 5).toISOString(), details: "Loaded Fries marked sold out", actionType: "menu" },
];

/**
 * Deep-clones the seed so each call (and each "Reset demo data") gets an
 * independent copy that the services layer can safely mutate.
 */
export function buildSeed(): Seed {
  return structuredClone({
    businesses,
    outlets,
    categories,
    menuItems: enrichedMenuItems,
    availability,
    customers,
    orders,
    loyaltyAccounts,
    loyaltyRewards,
    loyaltySettings: loyaltySettingsSeed,
    loyaltyChangeLog,
    plans,
    subscriptions,
    staff,
    auditLogs,
    businessSettings,
  });
}

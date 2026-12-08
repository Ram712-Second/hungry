/**
 * Data shapes — section 14 of the frontend spec.
 * These are the only shapes pages may depend on. A real backend later
 * replaces the service implementations, never these types.
 */

export type BusinessStatus = "pending" | "active" | "suspended";

export interface BusinessFeatureFlags {
  loyalty: boolean;
  customBranding: boolean;
  reports: boolean;
}

export interface Business {
  id: string;
  name: string;
  slug: string;
  logoUrl: string;
  brandColor: string;
  status: BusinessStatus;
  planId: string;
  highlight?: string;
  createdAt: string;
  featureFlags: BusinessFeatureFlags;
  /** Collected when a superadmin creates a business (owner invite). */
  ownerEmail?: string;
  ownerName?: string;
  phone?: string;
  outletName?: string;
}

export interface Outlet {
  id: string;
  businessId: string;
  name: string;
  slug: string;
  address: string;
  isOpen: boolean;
}

export interface Category {
  id: string;
  businessId: string;
  name: string;
  sort: number;
}

export interface MenuItem {
  id: string;
  businessId: string;
  categoryId: string;
  name: string;
  description: string;
  pricePaise: number;
  imageUrl: string;
  isVeg: boolean;
  countsForLoyalty: boolean;
  rewardEligible?: boolean;
  isActive: boolean;
  soldLast7Days?: number;
  salesLast7DaysPaise?: number;
}

export interface DailyAvailability {
  outletId: string;
  itemId: string;
  date: string; // YYYY-MM-DD
  isAvailable: boolean;
  isSoldOut: boolean;
  unitsSoldToday?: number;
  salesTodayPaise?: number;
}

export interface Customer {
  id: string;
  businessId: string;
  phone: string;
  name: string;
}

export type OrderStatus =
  | "pending_payment"
  | "paid"
  | "preparing"
  | "ready"
  | "collected"
  | "cancelled"
  | "refunded";

export type PaymentMethod = "upi" | "card" | "cash";

export interface OrderItem {
  itemId: string;
  nameSnapshot: string;
  unitPricePaise: number;
  quantity: number;
  isFreeReward: boolean;
  countsForLoyalty: boolean;
}

export interface Order {
  id: string;
  outletId: string;
  businessId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  orderDate: string; // YYYY-MM-DD
  tokenNumber: number;
  status: OrderStatus;
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  paymentMethod: PaymentMethod;
  paidAt: string | null;
  createdAt: string;
  items: OrderItem[];
  stampsEarned?: number;
  /** Names are optional so a status page can render without the menu cache. */
  businessName?: string;
  outletName?: string;
}

export type RewardScope = "any_loyalty_item" | "cheapest_only" | "selected_items";

export interface LoyaltySettings {
  enabled: boolean;
  target: number;
  dailyCap: number;
  rewardExpiryDays: number | null;
  rewardScope: RewardScope;
  freeItemsEarnStamps: boolean;
  requireOtpOnRedeem: boolean;
}

export interface LoyaltyAccount {
  customerId: string;
  stampsCurrent: number;
  stampsAddedToday: number;
  lifetimeStamps: number;
  rewardsEarned: number;
  rewardsUsed: number;
  totalSpentPaise: number;
}

export type LoyaltyRewardStatus = "available" | "reserved" | "redeemed" | "expired";

export interface LoyaltyReward {
  id: string;
  customerId: string;
  earnedAt: string;
  expiresAt: string | null;
  status: LoyaltyRewardStatus;
}

export interface Plan {
  id: string;
  name: string;
  pricePaiseMonthly: number;
  maxOutlets: number | null;
  features: string[];
}

export type SubscriptionStatus = "trial" | "active" | "overdue" | "cancelled";

export interface Subscription {
  businessId: string;
  planId: string;
  status: SubscriptionStatus;
  renewsOn: string;
  amountDuePaise: number;
  amountPaidPaise: number;
}

export type StaffRole = "superadmin" | "owner" | "staff";

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  active: boolean;
  businessId: string | null;
  ordersToday?: number;
}

export interface AuditLog {
  id: string;
  actor: string;
  action: string;
  businessId: string | null;
  at: string;
  details: string;
  actionType?: string;
}

export interface LoyaltyChangeLog {
  id: string;
  actor: string;
  at: string;
  field: string;
  oldValue: string;
  newValue: string;
}

export interface OpeningHours {
  day: string;
  open: string;
  close: string;
  closed: boolean;
}

export interface BusinessSettings {
  businessId: string;
  name: string;
  logoUrl: string;
  brandColor: string;
  welcomeMessage: string;
  acceptingOrders: boolean;
  openingHours: OpeningHours[];
  unpaidOrderTimeoutMinutes: number;
  pickupInstructions: string;
  razorpayKeyId: string;
  razorpaySecretSet: boolean;
  paymentConnected: boolean;
  lastSettlementNote: string;
  notificationSound: boolean;
  notificationSms: boolean;
  paused: boolean;
}

/** Cart is client-only; it is not persisted to any backend. */
export interface CartLine {
  itemId: string;
  name: string;
  unitPricePaise: number;
  quantity: number;
  isVeg: boolean;
  countsForLoyalty: boolean;
  imageUrl: string;
  /** Set while previewing/placing an order that redeems a free reward. */
  isFreeReward?: boolean;
}

/** Loyalty preview result used by checkout + order status (section 14 rule). */
export interface LoyaltyPreview {
  phone: string;
  known: boolean;
  customerName: string | null;
  settings: LoyaltySettings;
  /** stamps the customer has right now for the current cycle */
  currentStamps: number;
  /** qualifying loyalty items in this cart (excludes free rewards) */
  qualifyingItems: number;
  /** stamps this order will add (after the daily cap) */
  stampsToAdd: number;
  /** progress after this order, e.g. 4 */
  progressAfter: number;
  /** remainder carried after a reward is triggered */
  progressAfterRemainder: number;
  /** whether this order earns a reward */
  earnsReward: boolean;
  /** available rewards for this phone */
  availableRewards: LoyaltyReward[];
  /** daily cap headroom remaining today */
  dailyCapRemaining: number;
}

export interface DashboardStats {
  ordersToday: number;
  salesTodayPaise: number;
  shawarmasSold: number;
  rewardsRedeemedToday: number;
  averageOrderValuePaise: number;
  bestSeller: string;
  paymentSplit: { method: string; valuePaise: number }[];
  rewardsGivenTodayPaise: number;
  rewardsGivenTodayCount: number;
  salesLast7Days: { date: string; label: string; salesPaise: number; orders: number }[];
  topItems: { name: string; units: number; salesPaise: number }[];
}

export interface SalesReport {
  rangeLabel: string;
  totalSalesPaise: number;
  orders: number;
  averageOrderValuePaise: number;
  previousTotalSalesPaise: number;
  salesPerDay: { date: string; label: string; salesPaise: number; orders: number }[];
  ordersPerHour: { hour: string; orders: number }[];
  itemsWise: { name: string; units: number; salesPaise: number }[];
  paymentMethods: { method: string; valuePaise: number }[];
  loyalty: {
    stampsGiven: number;
    rewardsEarned: number;
    rewardsRedeemed: number;
    rewardsExpired: number;
    /** Total value given away as free rewards in the range. */
    rewardsGivenValuePaise: number;
  };
}

export interface PlatformStats {
  totalBusinesses: number;
  activeOutlets: number;
  ordersToday: number;
  platformSalesPaise: number;
  monthlySubscriptionPaise: number;
  newBusinessesPerMonth: { month: string; count: number }[];
  ordersPerDay: { date: string; label: string; orders: number }[];
  awaitingApproval: Business[];
  subscriptionsEndingSoon: (Subscription & { businessName: string; planName: string })[];
  topBusinesses: { name: string; salesThisMonthPaise: number; orders: number }[];
}

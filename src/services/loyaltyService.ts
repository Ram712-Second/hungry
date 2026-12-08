import type {
  CartLine,
  Customer,
  LoyaltyAccount,
  LoyaltyChangeLog,
  LoyaltyPreview,
  LoyaltyReward,
  LoyaltySettings,
  Order,
  OrderStatus,
  RewardScope,
} from "@/types";
import { supabase } from "@/lib/supabase";
import { activeBusinessId, activeOutletSlug } from "./context";
import { authService } from "./authService";
import { invokeFunction, throwIfError } from "./backend";

export interface LoyaltyLookup {
  found: boolean;
  phone: string;
  customer: Customer | null;
  account: LoyaltyAccount | null;
  settings: LoyaltySettings;
  rewards: LoyaltyReward[];
  recentOrders: Order[];
  stampsAddedToday: number;
}

interface PublicLoyalty {
  enabled: boolean;
  target: number;
  dailyCap: number;
  expiryDays: number | null;
  scope: RewardScope;
  freeItemsEarnStamps?: boolean;
  requireOtpOnRedeem?: boolean;
}

interface RewardJson {
  id: string;
  earnedAt: string;
  expiresAt: string | null;
  status: LoyaltyReward["status"];
}

interface LookupResponse {
  found: boolean;
  phone: string;
  stampsCurrent: number;
  stampsAddedToday: number;
  stampsLifetime: number;
  rewardsEarned: number;
  rewardsUsed: number;
  totalSpentPaise: number;
  loyalty: PublicLoyalty;
  rewards: RewardJson[];
  recentOrders: {
    id: string;
    token: number | null;
    totalPaise: number;
    status: OrderStatus;
    createdAt: string;
    orderDate: string;
  }[];
}

interface PreviewResponse {
  found: boolean;
  settings: PublicLoyalty;
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  stampsToAdd: number;
  earnsReward: boolean;
  currentStamps: number;
  qualifyingItems: number;
  dailyCapRemaining: number;
  progressAfter: number;
  progressAfterRemainder: number;
  availableRewards: RewardJson[];
}

const FIELD_LABELS: Record<string, string> = {
  loyalty_enabled: "Loyalty enabled",
  loyalty_target: "Target",
  loyalty_daily_cap: "Daily cap",
  loyalty_reward_expiry_days: "Reward expiry",
  loyalty_reward_scope: "Free item rule",
  free_items_earn_stamps: "Free items earn stamps",
  require_otp_on_redeem: "Require OTP on redeem",
  pending_order_timeout_minutes: "Unpaid-order timeout",
  accepts_orders: "Accepting orders",
  order_hours: "Opening hours",
  pickup_note: "Pickup instructions",
  welcome_message: "Welcome message",
  name: "Business name",
  logo_url: "Logo",
  brand_color: "Brand colour",
};

function mapLoyalty(loyalty: PublicLoyalty): LoyaltySettings {
  return {
    enabled: loyalty.enabled,
    target: loyalty.target,
    dailyCap: loyalty.dailyCap,
    rewardExpiryDays: loyalty.expiryDays,
    rewardScope: loyalty.scope,
    freeItemsEarnStamps: loyalty.freeItemsEarnStamps ?? false,
    requireOtpOnRedeem: loyalty.requireOtpOnRedeem ?? false,
  };
}

function mapReward(reward: RewardJson, customerId = ""): LoyaltyReward {
  return {
    id: reward.id,
    customerId,
    earnedAt: reward.earnedAt,
    expiresAt: reward.expiresAt,
    status: reward.status,
  };
}

function mapRecentOrder(
  row: LookupResponse["recentOrders"][number],
  phone: string,
  businessId: string,
): Order {
  return {
    id: row.id,
    outletId: "",
    businessId,
    customerId: "",
    customerName: "",
    customerPhone: phone,
    orderDate: row.orderDate,
    tokenNumber: row.token ?? 0,
    status: row.status,
    subtotalPaise: row.totalPaise,
    discountPaise: 0,
    totalPaise: row.totalPaise,
    paymentMethod: "upi",
    paidAt: row.status === "pending_payment" ? null : row.createdAt,
    createdAt: row.createdAt,
    items: [],
  };
}

function emptyLookup(phone: string, settings: LoyaltySettings): LoyaltyLookup {
  return {
    found: false,
    phone,
    customer: null,
    account: null,
    settings,
    rewards: [],
    recentOrders: [],
    stampsAddedToday: 0,
  };
}

export const loyaltyService = {
  async getSettings(businessId = activeBusinessId()): Promise<LoyaltySettings> {
    const { data, error } = await supabase
      .from("business_settings")
      .select(
        "loyalty_enabled, loyalty_target, loyalty_daily_cap, loyalty_reward_expiry_days, loyalty_reward_scope, free_items_earn_stamps, require_otp_on_redeem",
      )
      .eq("business_id", businessId)
      .maybeSingle();
    throwIfError(error);
    if (!data) {
      return {
        enabled: true,
        target: 7,
        dailyCap: 2,
        rewardExpiryDays: 60,
        rewardScope: "any_loyalty_item",
        freeItemsEarnStamps: false,
        requireOtpOnRedeem: false,
      };
    }
    return {
      enabled: data.loyalty_enabled,
      target: data.loyalty_target,
      dailyCap: data.loyalty_daily_cap,
      rewardExpiryDays: data.loyalty_reward_expiry_days,
      rewardScope: data.loyalty_reward_scope as RewardScope,
      freeItemsEarnStamps: data.free_items_earn_stamps,
      requireOtpOnRedeem: data.require_otp_on_redeem,
    };
  },

  async getChangeHistory(businessId = activeBusinessId()): Promise<LoyaltyChangeLog[]> {
    const { data, error } = await supabase
      .from("settings_history")
      .select("id, changed_by, setting_key, old_value, new_value, changed_at")
      .eq("business_id", businessId)
      .order("changed_at", { ascending: false })
      .limit(100);
    throwIfError(error);

    const actorIds = [...new Set((data ?? []).map((row) => row.changed_by).filter(Boolean))] as string[];
    const names = new Map<string, string>();
    if (actorIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", actorIds);
      (profiles ?? []).forEach((profile) => {
        names.set(profile.id, profile.full_name?.trim() || profile.email || "Team member");
      });
    }

    return (data ?? []).map((row) => ({
      id: String(row.id),
      actor: row.changed_by ? names.get(row.changed_by) ?? "Team member" : "System",
      at: row.changed_at,
      field: FIELD_LABELS[row.setting_key] ?? row.setting_key.replace(/_/g, " "),
      oldValue: row.old_value ?? "—",
      newValue: row.new_value ?? "—",
    }));
  },

  async saveSettings(next: LoyaltySettings): Promise<LoyaltySettings> {
    const businessId = activeBusinessId();
    const userId = authService.currentUser()?.userId ?? null;
    const { error } = await supabase
      .from("business_settings")
      .upsert(
        {
          business_id: businessId,
          loyalty_enabled: next.enabled,
          loyalty_target: next.target,
          loyalty_daily_cap: next.dailyCap,
          loyalty_reward_expiry_days: next.rewardExpiryDays,
          loyalty_reward_scope: next.rewardScope,
          free_items_earn_stamps: next.freeItemsEarnStamps,
          require_otp_on_redeem: next.requireOtpOnRedeem,
          updated_by: userId,
        },
        { onConflict: "business_id" },
      );
    throwIfError(error);
    return loyaltyService.getSettings(businessId);
  },

  async lookup(phone: string, outletSlug = activeOutletSlug()): Promise<LoyaltyLookup> {
    const businessId = activeBusinessId();
    const data = await invokeFunction<LookupResponse>("lookup-loyalty", { outletSlug, phone });
    const settings = mapLoyalty(data.loyalty);
    if (!data.found) return { ...emptyLookup(phone, settings), found: false };

    return {
      found: true,
      phone,
      customer: { id: "", businessId, phone, name: "" },
      account: {
        customerId: "",
        stampsCurrent: data.stampsCurrent,
        stampsAddedToday: data.stampsAddedToday,
        lifetimeStamps: data.stampsLifetime,
        rewardsEarned: data.rewardsEarned,
        rewardsUsed: data.rewardsUsed,
        totalSpentPaise: data.totalSpentPaise,
      },
      settings,
      rewards: data.rewards.map((reward) => mapReward(reward)),
      recentOrders: data.recentOrders.map((order) => mapRecentOrder(order, phone, businessId)),
      stampsAddedToday: data.stampsAddedToday,
    };
  },

  async listRewards(
    phone: string,
    outletSlug = activeOutletSlug(),
  ): Promise<LoyaltyReward[]> {
    const result = await loyaltyService.lookup(phone, outletSlug);
    return result.rewards;
  },

  async previewOrder(
    phone: string,
    cart: CartLine[],
    outletSlug = activeOutletSlug(),
  ): Promise<LoyaltyPreview> {
    const freeItemId = cart.find((line) => line.isFreeReward)?.itemId ?? null;
    const data = await invokeFunction<PreviewResponse>("preview-order", {
      outletSlug,
      phone,
      items: cart.map((line) => ({ itemId: line.itemId, quantity: line.quantity })),
      freeItemId,
    });

    return {
      phone,
      known: data.found,
      customerName: null,
      settings: mapLoyalty(data.settings),
      currentStamps: data.currentStamps,
      qualifyingItems: data.qualifyingItems,
      stampsToAdd: data.stampsToAdd,
      progressAfter: data.progressAfter,
      progressAfterRemainder: data.progressAfterRemainder,
      earnsReward: data.earnsReward,
      availableRewards: data.availableRewards.map((reward) => mapReward(reward)),
      dailyCapRemaining: data.dailyCapRemaining,
    };
  },

  /** Sends the optional redemption OTP. Returns devCode in local test mode. */
  async sendOtp(phone: string, outletSlug = activeOutletSlug()): Promise<{ devCode?: string }> {
    return invokeFunction<{ devCode?: string }>("send-otp", { outletSlug, phone });
  },

  /** Checks a code before checkout; create-order consumes it. */
  async verifyOtp(
    phone: string,
    code: string,
    outletSlug = activeOutletSlug(),
  ): Promise<{ otpToken: string }> {
    return invokeFunction<{ otpToken: string }>("verify-otp", { outletSlug, phone, code });
  },
};

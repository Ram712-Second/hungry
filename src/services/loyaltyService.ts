import type {
  CartLine,
  Customer,
  LoyaltyAccount,
  LoyaltyChangeLog,
  LoyaltyPreview,
  LoyaltyReward,
  LoyaltySettings,
  Order,
} from "@/types";
import { db } from "@/mock/db";
import { addDays, todayISO } from "@/lib/helpers";
import { withDelay, withMutation } from "./api";
import { DEFAULT_BUSINESS_ID, activeBusinessId } from "./context";
import { authService } from "./authService";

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

/** Marks any available reward whose expiry has passed as expired. */
function refreshRewards(): void {
  const now = Date.now();
  db.loyaltyRewards.forEach((reward) => {
    if (reward.status === "available" && reward.expiresAt && new Date(reward.expiresAt).getTime() < now) {
      reward.status = "expired";
    }
  });
}

/** Daily stamps used by the daily cap are derived from today's orders. */
function stampsAddedToday(customerId: string): number {
  const today = todayISO();
  return db.orders
    .filter((o) => o.customerId === customerId && o.orderDate === today && o.status !== "cancelled")
    .reduce((sum, o) => sum + (o.stampsEarned ?? 0), 0);
}

function ensureAccount(customerId: string): LoyaltyAccount {
  let account = db.loyaltyAccounts.find((a) => a.customerId === customerId);
  if (!account) {
    account = {
      customerId,
      stampsCurrent: 0,
      stampsAddedToday: 0,
      lifetimeStamps: 0,
      rewardsEarned: 0,
      rewardsUsed: 0,
      totalSpentPaise: 0,
    };
    db.loyaltyAccounts.push(account);
  }
  return account;
}

function findCustomer(phone: string, businessId: string): Customer | undefined {
  return db.customers.find((c) => c.phone === phone && c.businessId === businessId);
}

function rewardsFor(customerId: string): LoyaltyReward[] {
  return db.loyaltyRewards
    .filter((r) => r.customerId === customerId)
    .sort((a, b) => new Date(b.earnedAt).getTime() - new Date(a.earnedAt).getTime());
}

function qualifyingItems(cart: CartLine[]): number {
  return cart
    .filter((line) => line.countsForLoyalty && !line.isFreeReward)
    .reduce((sum, line) => sum + line.quantity, 0);
}

export const loyaltyService = {
  async getSettings(): Promise<LoyaltySettings> {
    return withDelay({ ...db.loyaltySettings });
  },

  async getChangeHistory(): Promise<LoyaltyChangeLog[]> {
    return withDelay([...db.loyaltyChangeLog].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()));
  },

  async saveSettings(next: LoyaltySettings): Promise<LoyaltySettings> {
    const previous = db.loyaltySettings;
    const actor = authService.currentUser()?.name ?? "Owner";
    const changes: { field: string; oldValue: string; newValue: string }[] = [];
    const compare = (field: string, oldValue: unknown, newValue: unknown) => {
      if (String(oldValue) !== String(newValue)) {
        changes.push({ field, oldValue: String(oldValue), newValue: String(newValue) });
      }
    };
    compare("Loyalty enabled", previous.enabled, next.enabled);
    compare("Target", previous.target, next.target);
    compare("Daily cap", previous.dailyCap, next.dailyCap);
    compare("Reward expiry", previous.rewardExpiryDays ?? "never", next.rewardExpiryDays ?? "never");
    compare("Free item rule", previous.rewardScope, next.rewardScope);
    compare("Free items earn stamps", previous.freeItemsEarnStamps, next.freeItemsEarnStamps);
    compare("Require OTP on redeem", previous.requireOtpOnRedeem, next.requireOtpOnRedeem);

    await withMutation(null);
    db.loyaltySettings = { ...next };
    changes.forEach((change) => {
      db.loyaltyChangeLog.unshift({
        id: `lc_${Math.random().toString(36).slice(2, 9)}`,
        actor,
        at: new Date().toISOString(),
        ...change,
      });
    });
    return withMutation({ ...db.loyaltySettings });
  },

  async lookup(phone: string, businessId: string = DEFAULT_BUSINESS_ID): Promise<LoyaltyLookup> {
    refreshRewards();
    const customer = findCustomer(phone, businessId);
    await withDelay(null);
    if (!customer) {
      return {
        found: false,
        phone,
        customer: null,
        account: null,
        settings: { ...db.loyaltySettings },
        rewards: [],
        recentOrders: [],
        stampsAddedToday: 0,
      };
    }
    const account = ensureAccount(customer.id);
    const recentOrders = db.orders
      .filter((o) => o.customerId === customer.id && o.status !== "cancelled" && o.status !== "pending_payment")
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 10);

    return {
      found: true,
      phone,
      customer,
      account: { ...account, stampsAddedToday: stampsAddedToday(customer.id) },
      settings: { ...db.loyaltySettings },
      rewards: rewardsFor(customer.id),
      recentOrders,
      stampsAddedToday: stampsAddedToday(customer.id),
    };
  },

  async listRewards(phone: string, businessId: string = DEFAULT_BUSINESS_ID): Promise<LoyaltyReward[]> {
    refreshRewards();
    const customer = findCustomer(phone, businessId);
    await withDelay(null);
    return customer ? rewardsFor(customer.id) : [];
  },

  async previewOrder(phone: string, cart: CartLine[]): Promise<LoyaltyPreview> {
    refreshRewards();
    const settings = { ...db.loyaltySettings };
    const customer = phone ? findCustomer(phone, activeBusinessId()) : undefined;
    await withDelay(null, 180);

    const account = customer ? ensureAccount(customer.id) : null;
    const currentStamps = account?.stampsCurrent ?? 0;
    const addedToday = customer ? stampsAddedToday(customer.id) : 0;
    const dailyCapRemaining = Math.max(0, settings.dailyCap - addedToday);

    const q = qualifyingItems(cart);
    const stampsToAdd = settings.enabled ? Math.min(q, dailyCapRemaining) : 0;
    const projected = currentStamps + stampsToAdd;
    const rewardsEarned = settings.enabled ? Math.floor(projected / settings.target) : 0;
    const earnsReward = rewardsEarned > 0;
    const progressAfter = settings.enabled
      ? earnsReward
        ? projected % settings.target
        : projected
      : currentStamps;

    return {
      phone,
      known: Boolean(customer),
      customerName: customer?.name ?? null,
      settings,
      currentStamps,
      qualifyingItems: q,
      stampsToAdd,
      progressAfter,
      progressAfterRemainder: progressAfter,
      earnsReward,
      availableRewards: customer
        ? rewardsFor(customer.id).filter((r) => r.status === "available")
        : [],
      dailyCapRemaining,
    };
  },

  /**
   * Applies loyalty after a successful payment: adds stamps, issues a reward
   * if the target is reached, and redeems the selected reward if any.
   * Numbers always come from LoyaltySettings.
   */
  applyOrderLoyalty(
    order: Order,
    cart: CartLine[],
    redeemRewardId?: string | null,
  ): { stampsEarned: number; rewardEarned: LoyaltyReward | null } {
    refreshRewards();
    const settings = db.loyaltySettings;
    const account = ensureAccount(order.customerId);

    // Redeem a free reward first — the free item never earns stamps.
    if (redeemRewardId) {
      const reward = db.loyaltyRewards.find((r) => r.id === redeemRewardId && r.customerId === order.customerId);
      if (reward && reward.status === "available") {
        reward.status = "redeemed";
        account.rewardsUsed += 1;
      }
    }

    let stampsEarned = 0;
    let rewardEarned: LoyaltyReward | null = null;

    if (settings.enabled) {
      const addedToday = stampsAddedToday(order.customerId);
      const dailyCapRemaining = Math.max(0, settings.dailyCap - addedToday);
      stampsEarned = Math.min(qualifyingItems(cart), dailyCapRemaining);

      account.stampsCurrent += stampsEarned;
      account.lifetimeStamps += stampsEarned;

      if (account.stampsCurrent >= settings.target) {
        account.stampsCurrent -= settings.target;
        account.rewardsEarned += 1;
        rewardEarned = {
          id: `r_${Math.random().toString(36).slice(2, 9)}`,
          customerId: order.customerId,
          earnedAt: new Date().toISOString(),
          expiresAt: settings.rewardExpiryDays
            ? addDays(new Date(), settings.rewardExpiryDays).toISOString()
            : null,
          status: "available",
        };
        db.loyaltyRewards.unshift(rewardEarned);
      }
    }

    account.stampsAddedToday = stampsAddedToday(order.customerId);
    account.totalSpentPaise += order.totalPaise;
    return { stampsEarned, rewardEarned };
  },
};

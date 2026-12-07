import type { AuditLog, Business, Plan, PlatformStats, Subscription } from "@/types";
import { db } from "@/mock/db";
import { addDays, todayISO } from "@/lib/helpers";
import { fail, withDelay, withMutation } from "./api";

export interface BusinessRow extends Business {
  ownerName: string;
  planName: string;
  outletCount: number;
  salesThisMonthPaise: number;
  ordersThisMonth: number;
}

export interface SubscriptionRow extends Subscription {
  businessName: string;
  planName: string;
}

function isSale(o: { paidAt: string | null; status: string }): boolean {
  return Boolean(o.paidAt) && o.status !== "cancelled" && o.status !== "refunded" && o.status !== "pending_payment";
}

function monthStart(): number {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export const superService = {
  async listBusinesses(): Promise<BusinessRow[]> {
    const rows: BusinessRow[] = db.businesses.map((business) => {
      const owner = db.staff.find((s) => s.businessId === business.id && s.role === "owner");
      const plan = db.plans.find((p) => p.id === business.planId);
      const orders = db.orders.filter((o) => o.businessId === business.id);
      const monthOrders = orders.filter(
        (o) => new Date(o.createdAt).getTime() >= monthStart() && isSale(o),
      );
      return {
        ...business,
        ownerName: owner?.name ?? "—",
        planName: plan?.name ?? "—",
        outletCount: db.outlets.filter((o) => o.businessId === business.id).length,
        salesThisMonthPaise: monthOrders.reduce((s, o) => s + o.totalPaise, 0),
        ordersThisMonth: monthOrders.length,
      };
    });
    return withDelay(rows);
  },

  async getBusiness(id: string): Promise<BusinessRow | null> {
    const all = await this.listBusinesses();
    return all.find((b) => b.id === id) ?? null;
  },

  async saveBusiness(business: Business): Promise<Business> {
    await withMutation(null);
    const index = db.businesses.findIndex((b) => b.id === business.id);
    if (index >= 0) db.businesses[index] = { ...db.businesses[index], ...business };
    else db.businesses.push({ ...business });
    return withMutation({ ...business });
  },

  async setBusinessStatus(id: string, status: Business["status"]): Promise<Business> {
    await withMutation(null);
    const business = db.businesses.find((b) => b.id === id);
    if (!business) fail("That business no longer exists.");
    business.status = status;
    db.auditLogs.unshift({
      id: `a_${Math.random().toString(36).slice(2, 9)}`,
      actor: "Meera Nair",
      action: `${status === "suspended" ? "Suspended" : status === "active" ? "Approved" : "Updated"} business ${business.name}`,
      businessId: business.id,
      at: new Date().toISOString(),
      details: `Status set to ${status}`,
      actionType: "business",
    });
    return withMutation({ ...business });
  },

  async deleteBusiness(id: string): Promise<void> {
    await withMutation(null);
    const index = db.businesses.findIndex((b) => b.id === id);
    if (index >= 0) db.businesses.splice(index, 1);
    await withMutation(null);
  },

  async listPlans(): Promise<(Plan & { businessCount: number })[]> {
    const rows = db.plans.map((plan) => ({
      ...plan,
      businessCount: db.businesses.filter((b) => b.planId === plan.id).length,
    }));
    return withDelay(rows);
  },

  async savePlan(plan: Plan): Promise<Plan> {
    await withMutation(null);
    const index = db.plans.findIndex((p) => p.id === plan.id);
    if (index >= 0) db.plans[index] = { ...db.plans[index], ...plan };
    else db.plans.push({ ...plan });
    return withMutation({ ...plan });
  },

  async listSubscriptions(): Promise<SubscriptionRow[]> {
    const rows = db.subscriptions.map((sub) => ({
      ...sub,
      businessName: db.businesses.find((b) => b.id === sub.businessId)?.name ?? "—",
      planName: db.plans.find((p) => p.id === sub.planId)?.name ?? "—",
    }));
    return withDelay(rows);
  },

  async saveSubscription(sub: Subscription): Promise<Subscription> {
    await withMutation(null);
    const index = db.subscriptions.findIndex((s) => s.businessId === sub.businessId);
    if (index >= 0) db.subscriptions[index] = { ...db.subscriptions[index], ...sub };
    else db.subscriptions.push({ ...sub });
    return withMutation({ ...sub });
  },

  async listAuditLogs(): Promise<AuditLog[]> {
    const rows = [...db.auditLogs].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
    return withDelay(rows);
  },

  /** Per-business daily sales trend for the business detail page. */
  async businessSalesTrend(
    businessId: string,
    days = 7,
  ): Promise<{ date: string; label: string; orders: number; salesPaise: number }[]> {
    const rows = Array.from({ length: days }, (_, index) => {
      const day = addDays(new Date(), -(days - 1 - index));
      const date = todayISO(day);
      const dayOrders = db.orders.filter((o) => o.businessId === businessId && o.orderDate === date && isSale(o));
      return {
        date,
        label: day.toLocaleDateString("en-IN", { weekday: "short" }),
        orders: dayOrders.length,
        salesPaise: dayOrders.reduce((s, o) => s + o.totalPaise, 0),
      };
    });
    return withDelay(rows);
  },

  async platformStats(): Promise<PlatformStats> {
    const today = todayISO();
    const allOrders = db.orders;
    const platformSalesPaise = allOrders.filter(isSale).reduce((s, o) => s + o.totalPaise, 0);
    const ordersToday = allOrders.filter((o) => o.orderDate === today && isSale(o)).length;
    const monthlySubscriptionPaise = db.subscriptions
      .filter((s) => s.status === "active")
      .reduce((sum, s) => {
        const plan = db.plans.find((p) => p.id === s.planId);
        return sum + (plan?.pricePaiseMonthly ?? 0);
      }, 0);

    const newBusinessesPerMonth = Array.from({ length: 6 }, (_, index) => {
      const d = addDays(new Date(), -30 * (5 - index));
      return {
        month: d.toLocaleDateString("en-IN", { month: "short" }),
        count: Math.max(1, Math.round(2 + index * 0.8)),
      };
    });

    const ordersPerDay = Array.from({ length: 7 }, (_, index) => {
      const day = addDays(new Date(), -(6 - index));
      const date = todayISO(day);
      const count = allOrders.filter((o) => o.orderDate === date && isSale(o)).length;
      return {
        date,
        label: day.toLocaleDateString("en-IN", { weekday: "short" }),
        orders: count,
      };
    });

    const businesses = await this.listBusinesses();
    const subscriptions = await this.listSubscriptions();
    const soon = subscriptions
      .filter((s) => {
        const days = (new Date(s.renewsOn).getTime() - Date.now()) / 86400000;
        return days >= 0 && days <= 14 && s.status !== "cancelled";
      })
      .sort((a, b) => new Date(a.renewsOn).getTime() - new Date(b.renewsOn).getTime());

    const result: PlatformStats = {
      totalBusinesses: db.businesses.length,
      activeOutlets: db.outlets.length,
      ordersToday,
      platformSalesPaise,
      monthlySubscriptionPaise,
      newBusinessesPerMonth,
      ordersPerDay,
      awaitingApproval: businesses.filter((b) => b.status === "pending"),
      subscriptionsEndingSoon: soon,
      topBusinesses: [...businesses]
        .sort((a, b) => b.salesThisMonthPaise - a.salesThisMonthPaise)
        .slice(0, 5)
        .map((b) => ({ name: b.name, salesThisMonthPaise: b.salesThisMonthPaise, orders: b.ordersThisMonth })),
    };
    return withDelay(result, 260);
  },
};

import type {
  AuditLog,
  Business,
  BusinessFeatureFlags,
  Plan,
  PlatformStats,
  Subscription,
} from "@/types";
import { supabase } from "@/lib/supabase";
import { addDays, todayISO } from "@/lib/helpers";
import { invokeFunction, throwIfError } from "./backend";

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

const UNLIMITED = 999999;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SALE_STATUSES = ["paid", "preparing", "ready", "collected"];

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function monthStart(): Date {
  const date = new Date();
  date.setDate(1);
  date.setHours(0, 0, 0, 0);
  return date;
}

function indiaDateKey(value: string | Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    typeof value === "string" ? new Date(value) : value,
  );
}

function mapFlags(value: unknown): BusinessFeatureFlags {
  const flags = (value && typeof value === "object" ? value : {}) as Partial<BusinessFeatureFlags>;
  // A missing key means enabled (the backend treats it the same way), so an
  // existing business with `{}` flags does not look disabled in this page.
  return {
    loyalty: flags.loyalty ?? true,
    customBranding: flags.customBranding ?? true,
    reports: flags.reports ?? true,
  };
}

function featureList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (value && typeof value === "object") return Object.keys(value);
  return [];
}

function detailsText(value: unknown): string {
  if (!value) return "—";
  if (typeof value === "string") return value;
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, entry]) => `${key}: ${typeof entry === "object" ? JSON.stringify(entry) : String(entry)}`)
      .join(", ");
  }
  return String(value);
}

function actionType(action: string): string {
  if (action.includes("order")) return "order";
  if (action.includes("loyalty") || action.includes("settings")) return "settings";
  if (action.includes("razorpay") || action.includes("subscription") || action.includes("plan")) return "billing";
  if (action.includes("staff") || action.includes("profile")) return "staff";
  if (action.includes("business")) return "business";
  return "system";
}

export const superService = {
  async listBusinesses(): Promise<BusinessRow[]> {
    const { data: businessRows, error } = await supabase
      .from("businesses")
      .select(
        "id, name, slug, logo_url, brand_color, status, plan_id, feature_flags, created_at, plans(name), outlets(id)",
      )
      .order("created_at", { ascending: false });
    throwIfError(error);

    const ids = (businessRows ?? []).map((row) => row.id);
    const [ownersRes, ordersRes] = await Promise.all([
      ids.length
        ? supabase
            .from("profiles")
            .select("business_id, full_name, email, role")
            .in("business_id", ids)
            .eq("role", "owner")
        : Promise.resolve({ data: [], error: null }),
      ids.length
        ? supabase
            .from("orders")
            .select("business_id, total_paise, status, paid_at")
            .in("business_id", ids)
            .in("status", SALE_STATUSES)
            .gte("paid_at", monthStart().toISOString())
        : Promise.resolve({ data: [], error: null }),
    ]);
    throwIfError(ownersRes.error);
    throwIfError(ordersRes.error);

    const ownerByBusiness = new Map<string, string>();
    for (const owner of ownersRes.data ?? []) {
      if (!owner.business_id) continue;
      ownerByBusiness.set(owner.business_id, owner.full_name?.trim() || owner.email || "—");
    }

    const salesByBusiness = new Map<string, { sales: number; orders: number }>();
    for (const order of ordersRes.data ?? []) {
      const entry = salesByBusiness.get(order.business_id) ?? { sales: 0, orders: 0 };
      entry.sales += order.total_paise ?? 0;
      entry.orders += 1;
      salesByBusiness.set(order.business_id, entry);
    }

    return (businessRows ?? []).map((row) => {
      const plan = Array.isArray(row.plans) ? row.plans[0] : row.plans;
      const outlets = Array.isArray(row.outlets) ? row.outlets : [];
      const sales = salesByBusiness.get(row.id) ?? { sales: 0, orders: 0 };
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        logoUrl: row.logo_url ?? "",
        brandColor: row.brand_color,
        status: row.status,
        planId: row.plan_id ?? "",
        highlight: "",
        createdAt: row.created_at,
        featureFlags: mapFlags(row.feature_flags),
        ownerName: ownerByBusiness.get(row.id) ?? "—",
        planName: plan?.name ?? "—",
        outletCount: outlets.length,
        salesThisMonthPaise: sales.sales,
        ordersThisMonth: sales.orders,
      };
    });
  },

  async getBusiness(id: string): Promise<BusinessRow | null> {
    const all = await superService.listBusinesses();
    return all.find((business) => business.id === id) ?? null;
  },

  /** Creates a business through create-business, or updates an existing one. */
  async saveBusiness(business: Business): Promise<Business> {
    if (isUuid(business.id)) {
      const { error } = await supabase
        .from("businesses")
        .update({
          name: business.name,
          slug: business.slug,
          logo_url: business.logoUrl || null,
          brand_color: business.brandColor,
          status: business.status,
          plan_id: business.planId || null,
          feature_flags: business.featureFlags,
        })
        .eq("id", business.id);
      throwIfError(error);
      await supabase.rpc("log_audit", {
        p_business: business.id,
        p_action: "business_updated",
        p_details: { name: business.name, status: business.status, plan_id: business.planId },
      });
      return { ...business };
    }

    if (!business.ownerEmail) {
      throw new Error("An owner email is required to create a business.");
    }

    const created = await invokeFunction<{ businessId: string }>("create-business", {
      name: business.name,
      slug: business.slug,
      ownerEmail: business.ownerEmail,
      ownerName: business.ownerName ?? "",
      planId: business.planId || undefined,
      outletName: business.outletName ?? `${business.name} Truck`,
      outletSlug: business.slug,
      logoUrl: business.logoUrl || undefined,
      brandColor: business.brandColor,
      status: business.status,
    });

    const fresh = await superService.getBusiness(created.businessId);
    return fresh ?? { ...business, id: created.businessId };
  },

  async setBusinessStatus(id: string, status: Business["status"]): Promise<Business> {
    const { error } = await supabase.from("businesses").update({ status }).eq("id", id);
    throwIfError(error);
    await supabase.rpc("log_audit", {
      p_business: id,
      p_action: `business_status_${status}`,
      p_details: { status },
    });
    return (await superService.getBusiness(id)) ?? ({ id, status } as Business);
  },

  async deleteBusiness(id: string): Promise<void> {
    const { error } = await supabase.from("businesses").delete().eq("id", id);
    throwIfError(error);
  },

  async listPlans(): Promise<(Plan & { businessCount: number })[]> {
    const [{ data, error }, { data: businesses, error: businessError }] = await Promise.all([
      supabase
        .from("plans")
        .select("id, name, price_paise_monthly, max_outlets, features")
        .order("price_paise_monthly", { ascending: true }),
      supabase.from("businesses").select("plan_id"),
    ]);
    throwIfError(error);
    throwIfError(businessError);

    const counts = new Map<string, number>();
    for (const business of businesses ?? []) {
      if (!business.plan_id) continue;
      counts.set(business.plan_id, (counts.get(business.plan_id) ?? 0) + 1);
    }

    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      pricePaiseMonthly: row.price_paise_monthly,
      maxOutlets: row.max_outlets >= UNLIMITED ? null : row.max_outlets,
      features: featureList(row.features),
      businessCount: counts.get(row.id) ?? 0,
    }));
  },

  async savePlan(plan: Plan): Promise<Plan> {
    const payload = {
      name: plan.name,
      price_paise_monthly: plan.pricePaiseMonthly,
      max_outlets: plan.maxOutlets ?? UNLIMITED,
      features: plan.features,
      is_active: true,
    };
    if (isUuid(plan.id)) {
      const { error } = await supabase.from("plans").update(payload).eq("id", plan.id);
      throwIfError(error);
    } else {
      const { error } = await supabase.from("plans").insert(payload);
      throwIfError(error);
    }
    return { ...plan };
  },

  async listSubscriptions(): Promise<SubscriptionRow[]> {
    const { data, error } = await supabase
      .from("subscriptions")
      .select(
        "id, business_id, plan_id, status, current_period_end, trial_ends_at, last_paid_at, created_at, plans(name, price_paise_monthly), businesses(name)",
      )
      .order("created_at", { ascending: false });
    throwIfError(error);

    return (data ?? []).map((row) => {
      const plan = Array.isArray(row.plans) ? row.plans[0] : row.plans;
      const business = Array.isArray(row.businesses) ? row.businesses[0] : row.businesses;
      const price = plan?.price_paise_monthly ?? 0;
      return {
        businessId: row.business_id,
        planId: row.plan_id,
        status: row.status,
        renewsOn: row.current_period_end ?? row.trial_ends_at ?? row.created_at,
        amountDuePaise: price,
        amountPaidPaise: row.last_paid_at ? price : 0,
        businessName: business?.name ?? "—",
        planName: plan?.name ?? "—",
      };
    });
  },

  async saveSubscription(sub: Subscription): Promise<Subscription> {
    const { data: existing, error: findError } = await supabase
      .from("subscriptions")
      .select("id")
      .eq("business_id", sub.businessId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    throwIfError(findError);

    const paidNow = sub.status === "active" && sub.amountPaidPaise > 0;
    const payload = {
      business_id: sub.businessId,
      plan_id: sub.planId,
      status: sub.status,
      current_period_end: sub.renewsOn,
      trial_ends_at: sub.status === "trial" ? sub.renewsOn : null,
      last_paid_at: paidNow ? new Date().toISOString() : null,
    };

    if (existing?.id) {
      const { error } = await supabase.from("subscriptions").update(payload).eq("id", existing.id);
      throwIfError(error);
    } else {
      const { error } = await supabase.from("subscriptions").insert(payload);
      throwIfError(error);
    }
    return { ...sub };
  },

  async listAuditLogs(): Promise<AuditLog[]> {
    const { data, error } = await supabase
      .from("audit_logs")
      .select("id, business_id, actor_id, action, details, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    throwIfError(error);

    const actorIds = [...new Set((data ?? []).map((row) => row.actor_id).filter(Boolean))] as string[];
    const names = new Map<string, string>();
    if (actorIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", actorIds);
      for (const profile of profiles ?? []) {
        names.set(profile.id, profile.full_name?.trim() || profile.email || "Team member");
      }
    }

    return (data ?? []).map((row) => ({
      id: String(row.id),
      actor: row.actor_id ? names.get(row.actor_id) ?? "Team member" : "System",
      action: row.action,
      businessId: row.business_id,
      at: row.created_at,
      details: detailsText(row.details),
      actionType: actionType(row.action),
    }));
  },

  /** Per-business daily sales trend for the business detail page. */
  async businessSalesTrend(
    businessId: string,
    days = 7,
  ): Promise<{ date: string; label: string; orders: number; salesPaise: number }[]> {
    const from = addDays(new Date(), -(days - 1));
    from.setHours(0, 0, 0, 0);

    const { data, error } = await supabase
      .from("orders")
      .select("paid_at, total_paise")
      .eq("business_id", businessId)
      .in("status", SALE_STATUSES)
      .gte("paid_at", from.toISOString());
    throwIfError(error);

    const buckets = new Map<string, { orders: number; salesPaise: number }>();
    for (const order of data ?? []) {
      if (!order.paid_at) continue;
      const key = indiaDateKey(order.paid_at);
      const entry = buckets.get(key) ?? { orders: 0, salesPaise: 0 };
      entry.orders += 1;
      entry.salesPaise += order.total_paise ?? 0;
      buckets.set(key, entry);
    }

    return Array.from({ length: days }, (_, index) => {
      const day = addDays(new Date(), -(days - 1 - index));
      const date = todayISO(day);
      const entry = buckets.get(date) ?? { orders: 0, salesPaise: 0 };
      return {
        date,
        label: day.toLocaleDateString("en-IN", { weekday: "short" }),
        orders: entry.orders,
        salesPaise: entry.salesPaise,
      };
    });
  },

  async platformStats(): Promise<PlatformStats> {
    const today = todayISO();

    const [totalsRes, businesses, subscriptions, ordersRes] = await Promise.all([
      supabase.rpc("report_platform_totals", { p_from: today, p_to: today }),
      superService.listBusinesses(),
      superService.listSubscriptions(),
      supabase
        .from("orders")
        .select("order_date, total_paise, status")
        .in("status", SALE_STATUSES)
        .gte("order_date", todayISO(addDays(new Date(), -6)))
        .lte("order_date", today),
    ]);
    throwIfError(totalsRes.error);
    throwIfError(ordersRes.error);

    const totals = (Array.isArray(totalsRes.data) ? totalsRes.data[0] : totalsRes.data) ?? {
      total_businesses: 0,
      active_outlets: 0,
      orders_today: 0,
      platform_sales_paise: 0,
      monthly_subscription_paise: 0,
    };

    const orderCounts = new Map<string, number>();
    for (const order of ordersRes.data ?? []) {
      orderCounts.set(order.order_date, (orderCounts.get(order.order_date) ?? 0) + 1);
    }
    const ordersPerDay = Array.from({ length: 7 }, (_, index) => {
      const day = addDays(new Date(), -(6 - index));
      const date = todayISO(day);
      return {
        date,
        label: day.toLocaleDateString("en-IN", { weekday: "short" }),
        orders: orderCounts.get(date) ?? 0,
      };
    });

    const newBusinessesPerMonth = Array.from({ length: 6 }, (_, index) => {
      const month = new Date();
      month.setDate(1);
      month.setMonth(month.getMonth() - (5 - index));
      const key = `${month.getFullYear()}-${month.getMonth()}`;
      const count = businesses.filter((business) => {
        if (!business.createdAt) return false;
        const created = new Date(business.createdAt);
        return `${created.getFullYear()}-${created.getMonth()}` === key;
      }).length;
      return {
        month: month.toLocaleDateString("en-IN", { month: "short" }),
        count,
      };
    });

    const soon = subscriptions
      .filter((sub) => {
        if (sub.status === "cancelled") return false;
        const days = (new Date(sub.renewsOn).getTime() - Date.now()) / 86400000;
        return days >= 0 && days <= 14;
      })
      .sort((a, b) => new Date(a.renewsOn).getTime() - new Date(b.renewsOn).getTime());

    return {
      totalBusinesses: totals.total_businesses,
      activeOutlets: totals.active_outlets,
      ordersToday: orderCounts.get(today) ?? totals.orders_today,
      platformSalesPaise: Number(totals.platform_sales_paise),
      monthlySubscriptionPaise: Number(totals.monthly_subscription_paise),
      newBusinessesPerMonth,
      ordersPerDay,
      awaitingApproval: businesses.filter((business) => business.status === "pending"),
      subscriptionsEndingSoon: soon,
      topBusinesses: [...businesses]
        .sort((a, b) => b.salesThisMonthPaise - a.salesThisMonthPaise)
        .slice(0, 5)
        .map((business) => ({
          name: business.name,
          salesThisMonthPaise: business.salesThisMonthPaise,
          orders: business.ordersThisMonth,
        })),
    };
  },
};

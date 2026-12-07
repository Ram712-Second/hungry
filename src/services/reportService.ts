import type { DashboardStats, Order, SalesReport } from "@/types";
import { db } from "@/mock/db";
import { addDays, todayISO } from "@/lib/helpers";
import { withDelay } from "./api";
import { activeBusinessId } from "./context";

export interface DateRange {
  from: Date;
  to: Date;
  label: string;
}

export function rangeFromPreset(preset: "today" | "7d" | "30d"): DateRange {
  const to = new Date();
  if (preset === "today") return { from: new Date(), to, label: "Today" };
  if (preset === "7d") return { from: addDays(to, -6), to, label: "Last 7 days" };
  return { from: addDays(to, -29), to, label: "Last 30 days" };
}

function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function endOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

/** A "sale" is a paid order that was not cancelled or refunded. */
function isSale(order: Order): boolean {
  return Boolean(order.paidAt) && order.status !== "cancelled" && order.status !== "refunded" && order.status !== "pending_payment";
}

function ordersIn(range: DateRange, businessId: string): Order[] {
  const from = startOfDay(range.from).getTime();
  const to = endOfDay(range.to).getTime();
  return db.orders.filter((o) => {
    if (o.businessId !== businessId) return false;
    const at = new Date(o.createdAt).getTime();
    return at >= from && at <= to;
  });
}

function sumSales(orders: Order[]): number {
  return orders.filter(isSale).reduce((sum, o) => sum + o.totalPaise, 0);
}

function itemsWise(orders: Order[]): { name: string; units: number; salesPaise: number }[] {
  const map = new Map<string, { name: string; units: number; salesPaise: number }>();
  orders.filter(isSale).forEach((o) => {
    o.items.forEach((line) => {
      const entry = map.get(line.itemId) ?? { name: line.nameSnapshot, units: 0, salesPaise: 0 };
      entry.units += line.quantity;
      entry.salesPaise += line.unitPricePaise * line.quantity;
      map.set(line.itemId, entry);
    });
  });
  return [...map.values()].sort((a, b) => b.units - a.units);
}

export const reportService = {
  async getDashboard(range: DateRange = rangeFromPreset("7d")): Promise<DashboardStats> {
    const businessId = activeBusinessId();
    const today = todayISO();
    const todayOrders = db.orders.filter(
      (o) => o.businessId === businessId && o.orderDate === today && isSale(o),
    );

    const salesTodayPaise = sumSales(todayOrders);
    const ordersToday = todayOrders.length;
    const shawarmasSold = todayOrders.reduce(
      (sum, o) => sum + o.items.filter((i) => i.countsForLoyalty).reduce((s, i) => s + i.quantity, 0),
      0,
    );
    const freeItemsToday = todayOrders.flatMap((o) => o.items.filter((i) => i.isFreeReward));
    const rewardsRedeemedToday = freeItemsToday.length;
    const rewardsGivenTodayPaise = todayOrders.reduce((sum, o) => sum + o.discountPaise, 0);

    const weekOrders = ordersIn(range, businessId).filter(isSale);
    const weekItems = itemsWise(weekOrders);

    const paymentAgg = { upi: 0, card: 0, cash: 0 };
    weekOrders.forEach((o) => {
      paymentAgg[o.paymentMethod] += o.totalPaise;
    });

    const salesLast7Days = Array.from({ length: 7 }, (_, index) => {
      const day = addDays(new Date(), -(6 - index));
      const date = todayISO(day);
      const dayOrders = db.orders.filter(
        (o) => o.businessId === businessId && o.orderDate === date && isSale(o),
      );
      return {
        date,
        label: day.toLocaleDateString("en-IN", { weekday: "short" }),
        salesPaise: dayOrders.reduce((s, o) => s + o.totalPaise, 0),
        orders: dayOrders.length,
      };
    });

    const result: DashboardStats = {
      ordersToday,
      salesTodayPaise,
      shawarmasSold,
      rewardsRedeemedToday,
      averageOrderValuePaise: ordersToday ? Math.round(salesTodayPaise / ordersToday) : 0,
      bestSeller: weekItems[0]?.name ?? "—",
      paymentSplit: [
        { method: "UPI", valuePaise: paymentAgg.upi },
        { method: "Card", valuePaise: paymentAgg.card },
      ],
      rewardsGivenTodayPaise,
      rewardsGivenTodayCount: rewardsRedeemedToday,
      salesLast7Days,
      topItems: weekItems.slice(0, 5),
    };
    return withDelay(result);
  },

  async getSalesReport(range: DateRange): Promise<SalesReport> {
    const businessId = activeBusinessId();
    const orders = ordersIn(range, businessId);
    const salesOrders = orders.filter(isSale);
    const totalSalesPaise = salesOrders.reduce((s, o) => s + o.totalPaise, 0);

    const spanDays = Math.max(
      1,
      Math.round((endOfDay(range.to).getTime() - startOfDay(range.from).getTime()) / 86400000),
    );
    const previousRange: DateRange = {
      from: addDays(range.from, -spanDays),
      to: addDays(range.to, -spanDays),
      label: "Previous period",
    };
    const previousTotalSalesPaise = sumSales(ordersIn(previousRange, businessId));

    const salesPerDay = Array.from({ length: spanDays }, (_, index) => {
      const day = addDays(range.from, index);
      const date = todayISO(day);
      const dayOrders = salesOrders.filter((o) => o.orderDate === date);
      return {
        date,
        label: day.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
        salesPaise: dayOrders.reduce((s, o) => s + o.totalPaise, 0),
        orders: dayOrders.length,
      };
    });

    const hourBuckets = new Map<number, number>();
    salesOrders.forEach((o) => {
      const hour = new Date(o.createdAt).getHours();
      hourBuckets.set(hour, (hourBuckets.get(hour) ?? 0) + 1);
    });
    const ordersPerHour = Array.from({ length: 14 }, (_, i) => {
      const hour = i + 9; // 9am to 10pm
      const label = `${hour % 12 === 0 ? 12 : hour % 12}${hour < 12 ? "am" : "pm"}`;
      return { hour: label, orders: hourBuckets.get(hour) ?? 0 };
    });

    const paymentAgg = { upi: 0, card: 0, cash: 0 };
    salesOrders.forEach((o) => {
      paymentAgg[o.paymentMethod] += o.totalPaise;
    });

    const stampsGiven = salesOrders.reduce((s, o) => s + (o.stampsEarned ?? 0), 0);
    const rewardsRedeemed = salesOrders.filter((o) => o.items.some((i) => i.isFreeReward)).length;
    const rewardsExpired = db.loyaltyRewards.filter((r) => r.status === "expired").length;
    const rewardsEarned = db.loyaltyRewards.filter(
      (r) => new Date(r.earnedAt).getTime() >= startOfDay(range.from).getTime(),
    ).length;
    const rewardsGivenValuePaise = salesOrders.reduce((s, o) => s + o.discountPaise, 0);

    return withDelay({
      rangeLabel: range.label,
      totalSalesPaise,
      orders: salesOrders.length,
      averageOrderValuePaise: salesOrders.length ? Math.round(totalSalesPaise / salesOrders.length) : 0,
      previousTotalSalesPaise,
      salesPerDay,
      ordersPerHour,
      itemsWise: itemsWise(salesOrders),
      paymentMethods: [
        { method: "UPI", valuePaise: paymentAgg.upi },
        { method: "Card", valuePaise: paymentAgg.card },
      ],
      loyalty: { stampsGiven, rewardsEarned, rewardsRedeemed, rewardsExpired, rewardsGivenValuePaise },
    });
  },

  /** Availability page: units and sales per item for a given date. */
  async getItemSales(date: string, businessId = activeBusinessId()) {
    const rows = db.orders.filter((o) => o.businessId === businessId && o.orderDate === date && isSale(o));
    const map = new Map<string, { units: number; salesPaise: number }>();
    rows.forEach((o) =>
      o.items.forEach((line) => {
        const entry = map.get(line.itemId) ?? { units: 0, salesPaise: 0 };
        entry.units += line.quantity;
        entry.salesPaise += line.unitPricePaise * line.quantity;
        map.set(line.itemId, entry);
      }),
    );
    return withDelay(map);
  },
};

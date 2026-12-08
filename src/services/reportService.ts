import type { DashboardStats, Order, SalesReport } from "@/types";
import { supabase } from "@/lib/supabase";
import { addDays, todayISO } from "@/lib/helpers";
import { activeBusinessId } from "./context";
import { throwIfError } from "./backend";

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

interface SalesDayRow {
  day: string;
  orders: number;
  sales_paise: number;
}

interface TopItemRow {
  name: string;
  units: number;
  sales_paise: number;
}

interface PaymentMethodRow {
  method: string;
  orders: number;
  sales_paise: number;
}

interface OrdersPerHourRow {
  hour: number;
  orders: number;
}

interface LoyaltyRow {
  stamps_given: number;
  rewards_earned: number;
  rewards_redeemed: number;
  rewards_expired: number;
  rewards_given_value_paise: number;
}

function dayLabel(value: string): string {
  const date = new Date(`${value}T00:00:00+05:30`);
  return date.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short" });
}

function shortDateLabel(value: string): string {
  const date = new Date(`${value}T00:00:00+05:30`);
  return date.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" });
}

function hourLabel(hour: number): string {
  const suffix = hour < 12 ? "am" : "pm";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}${suffix}`;
}

function rangeDates(range: DateRange): { from: string; to: string } {
  return { from: todayISO(range.from), to: todayISO(range.to) };
}

function eachDate(from: string, to: string): string[] {
  const dates: string[] = [];
  // Build the list in UTC so adding a day never shifts the calendar date.
  let cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  // Guard against an invalid range.
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(end.getTime())) return dates;
  while (cursor.getTime() <= end.getTime()) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
  }
  return dates;
}

async function salesByDay(from: string, to: string): Promise<SalesDayRow[]> {
  const { data, error } = await supabase.rpc("report_sales_by_day", { p_from: from, p_to: to });
  throwIfError(error);
  return (data ?? []) as SalesDayRow[];
}

async function topItems(from: string, to: string): Promise<TopItemRow[]> {
  const { data, error } = await supabase.rpc("report_top_items", { p_from: from, p_to: to });
  throwIfError(error);
  return (data ?? []) as TopItemRow[];
}

async function paymentMethods(from: string, to: string): Promise<PaymentMethodRow[]> {
  const { data, error } = await supabase.rpc("report_payment_methods", { p_from: from, p_to: to });
  throwIfError(error);
  return (data ?? []) as PaymentMethodRow[];
}

async function loyaltySummary(from: string, to: string): Promise<LoyaltyRow> {
  const { data, error } = await supabase.rpc("report_loyalty", { p_from: from, p_to: to });
  throwIfError(error);
  const rows = (data ?? []) as LoyaltyRow[];
  return (
    rows[0] ?? {
      stamps_given: 0,
      rewards_earned: 0,
      rewards_redeemed: 0,
      rewards_expired: 0,
      rewards_given_value_paise: 0,
    }
  );
}

async function loyaltyUnits(from: string, to: string): Promise<number> {
  const { data, error } = await supabase.rpc("report_loyalty_units", { p_from: from, p_to: to });
  throwIfError(error);
  return Number(data ?? 0);
}

function paymentSplit(rows: PaymentMethodRow[]): { method: string; valuePaise: number }[] {
  const labels: Record<string, string> = { upi: "UPI", card: "Card", cash: "Cash", unknown: "Other" };
  const totals = new Map<string, number>();
  for (const row of rows) {
    const key = row.method in labels ? row.method : "unknown";
    totals.set(key, (totals.get(key) ?? 0) + Number(row.sales_paise));
  }
  const order = ["upi", "card", "cash", "unknown"];
  const result = order
    .filter((key) => totals.has(key) || key === "upi" || key === "card")
    .map((key) => ({ method: labels[key], valuePaise: totals.get(key) ?? 0 }));
  return result.length ? result : [{ method: "UPI", valuePaise: 0 }];
}

export const reportService = {
  async getDashboard(range: DateRange = rangeFromPreset("7d")): Promise<DashboardStats> {
    const { from, to } = rangeDates(range);
    const today = todayISO();

    const [rangeSales, todaySales, rangeItems, methods, todayLoyalty, todayUnits] = await Promise.all([
      salesByDay(from, to),
      salesByDay(today, today),
      topItems(from, to),
      paymentMethods(from, to),
      loyaltySummary(today, today),
      loyaltyUnits(today, today),
    ]);

    const todayRow = todaySales[0];
    const ordersToday = todayRow?.orders ?? 0;
    const salesTodayPaise = Number(todayRow?.sales_paise ?? 0);
    const salesMap = new Map(rangeSales.map((row) => [row.day, row]));

    const salesLast7Days = eachDate(from, to).slice(-7).map((date) => {
      const row = salesMap.get(date);
      return {
        date,
        label: dayLabel(date),
        salesPaise: Number(row?.sales_paise ?? 0),
        orders: row?.orders ?? 0,
      };
    });

    return {
      ordersToday,
      salesTodayPaise,
      shawarmasSold: todayUnits,
      rewardsRedeemedToday: todayLoyalty.rewards_redeemed,
      averageOrderValuePaise: ordersToday ? Math.round(salesTodayPaise / ordersToday) : 0,
      bestSeller: rangeItems[0]?.name ?? "—",
      paymentSplit: paymentSplit(methods),
      rewardsGivenTodayPaise: Number(todayLoyalty.rewards_given_value_paise),
      rewardsGivenTodayCount: todayLoyalty.rewards_redeemed,
      salesLast7Days,
      topItems: rangeItems.slice(0, 5).map((row) => ({
        name: row.name,
        units: row.units,
        salesPaise: Number(row.sales_paise),
      })),
    };
  },

  async getSalesReport(range: DateRange): Promise<SalesReport> {
    const { from, to } = rangeDates(range);
    const spanDays = Math.max(1, eachDate(from, to).length);
    const previous = rangeDates({
      ...range,
      from: addDays(range.from, -spanDays),
      to: addDays(range.to, -spanDays),
    });

    const [sales, top, methods, loyalty, hourly, previousSales] = await Promise.all([
      salesByDay(from, to),
      topItems(from, to),
      paymentMethods(from, to),
      loyaltySummary(from, to),
      supabase.rpc("report_orders_per_hour", { p_from: from, p_to: to }),
      salesByDay(previous.from, previous.to),
    ]);
    throwIfError(hourly.error);

    const salesMap = new Map(sales.map((row) => [row.day, row]));
    const salesPerDay = eachDate(from, to).map((date) => {
      const row = salesMap.get(date);
      return {
        date,
        label: shortDateLabel(date),
        salesPaise: Number(row?.sales_paise ?? 0),
        orders: row?.orders ?? 0,
      };
    });

    const totalSalesPaise = sales.reduce((sum, row) => sum + Number(row.sales_paise), 0);
    const orders = sales.reduce((sum, row) => sum + row.orders, 0);
    const previousTotalSalesPaise = previousSales.reduce((sum, row) => sum + Number(row.sales_paise), 0);

    const hourMap = new Map(((hourly.data ?? []) as OrdersPerHourRow[]).map((row) => [row.hour, row.orders]));
    const ordersPerHour = Array.from({ length: 14 }, (_, index) => {
      const hour = index + 9; // 9am to 10pm
      return { hour: hourLabel(hour), orders: hourMap.get(hour) ?? 0 };
    });

    return {
      rangeLabel: range.label,
      totalSalesPaise,
      orders,
      averageOrderValuePaise: orders ? Math.round(totalSalesPaise / orders) : 0,
      previousTotalSalesPaise,
      salesPerDay,
      ordersPerHour,
      itemsWise: top.map((row) => ({
        name: row.name,
        units: row.units,
        salesPaise: Number(row.sales_paise),
      })),
      paymentMethods: paymentSplit(methods),
      loyalty: {
        stampsGiven: loyalty.stamps_given,
        rewardsEarned: loyalty.rewards_earned,
        rewardsRedeemed: loyalty.rewards_redeemed,
        rewardsExpired: loyalty.rewards_expired,
        rewardsGivenValuePaise: Number(loyalty.rewards_given_value_paise),
      },
    };
  },

  /** Availability page: units and sales per item for a given India date. */
  async getItemSales(date: string, businessId = activeBusinessId()) {
    const start = new Date(`${date}T00:00:00+05:30`).toISOString();
    const end = new Date(`${date}T00:00:00+05:30`);
    end.setDate(end.getDate() + 1);

    const { data, error } = await supabase
      .from("order_items")
      .select("item_id, quantity, unit_price_paise, orders!inner(business_id, status, paid_at)")
      .eq("business_id", businessId)
      .in("orders.status", ["paid", "preparing", "ready", "collected"])
      .gte("orders.paid_at", start)
      .lt("orders.paid_at", end.toISOString());
    throwIfError(error);

    const map = new Map<string, { units: number; salesPaise: number }>();
    for (const row of data ?? []) {
      if (!row.item_id) continue;
      const entry = map.get(row.item_id) ?? { units: 0, salesPaise: 0 };
      entry.units += row.quantity ?? 0;
      entry.salesPaise += (row.quantity ?? 0) * (row.unit_price_paise ?? 0);
      map.set(row.item_id, entry);
    }
    return map;
  },
};

export type { Order };

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Clock, Download, Gift, IndianRupee, Receipt, TrendingDown, TrendingUp } from "lucide-react";
import type { SalesReport } from "@/types";
import { rangeFromPreset, reportService, type DateRange } from "@/services/reportService";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { ChartCard } from "@/components/shared/ChartCard";
import { ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatINR, formatINRCompact } from "@/lib/format";
import { errorMessage, todayISO } from "@/lib/helpers";

type Preset = "today" | "7d" | "30d" | "custom";

const PRESETS: { value: Preset; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "custom", label: "Custom range" },
];

function parseISO(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const csv = [header, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Reports page (section 7.10): range picker, sales charts and the loyalty report. */
export default function ReportsPage() {
  const [preset, setPreset] = useState<Preset>("7d");
  const [customFrom, setCustomFrom] = useState(todayISO());
  const [customTo, setCustomTo] = useState(todayISO());

  const [report, setReport] = useState<SalesReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const range = useMemo<DateRange>(() => {
    if (preset === "custom") {
      return { from: parseISO(customFrom), to: parseISO(customTo), label: "Custom range" };
    }
    return rangeFromPreset(preset);
  }, [preset, customFrom, customTo]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await reportService.getSalesReport(range);
      setReport(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  const derived = useMemo(() => {
    if (!report) return null;
    const diff = report.totalSalesPaise - report.previousTotalSalesPaise;
    const pct = report.previousTotalSalesPaise
      ? Math.round((diff / report.previousTotalSalesPaise) * 100)
      : 0;
    const busiest = report.ordersPerHour.reduce(
      (best, row) => (row.orders > best.orders ? row : best),
      report.ordersPerHour[0] ?? { hour: "—", orders: 0 },
    );
    const topItem = report.itemsWise[0];
    const bottomItem = report.itemsWise[report.itemsWise.length - 1];
    return { diff, pct, busiest, topItem, bottomItem };
  }, [report]);

  const paymentTotal = report?.paymentMethods.reduce((sum, row) => sum + row.valuePaise, 0) ?? 0;
  const topItems = report ? report.itemsWise.slice(0, 8) : [];

  const exportItems = () => {
    if (!report || !report.itemsWise.length) {
      toast.error("There is nothing to export.");
      return;
    }
    downloadCsv(
      `items-${todayISO()}.csv`,
      ["Item", "Units", "Sales (INR)"],
      report.itemsWise.map((row) => [row.name, row.units, (row.salesPaise / 100).toFixed(2)]),
    );
    toast.success("Item-wise sales exported");
  };

  const exportSales = () => {
    if (!report || !report.salesPerDay.length) {
      toast.error("There is nothing to export.");
      return;
    }
    downloadCsv(
      `sales-${todayISO()}.csv`,
      ["Date", "Orders", "Sales (INR)"],
      report.salesPerDay.map((row) => [row.date, row.orders, (row.salesPaise / 100).toFixed(2)]),
    );
    toast.success("Sales report exported");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales reports"
        subtitle="Sales, busy hours and loyalty performance"
        help="Pick a date range to compare with the previous period and spot your rush times."
      />

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div className="space-y-2">
            <Label htmlFor="report-preset">Date range</Label>
            <Select value={preset} onValueChange={(value) => setPreset(value as Preset)}>
              <SelectTrigger id="report-preset" className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRESETS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {preset === "custom" ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="report-from">From</Label>
                <Input
                  id="report-from"
                  type="date"
                  value={customFrom}
                  max={customTo}
                  onChange={(event) => setCustomFrom(event.target.value)}
                  className="w-40"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="report-to">To</Label>
                <Input
                  id="report-to"
                  type="date"
                  value={customTo}
                  min={customFrom}
                  max={todayISO()}
                  onChange={(event) => setCustomTo(event.target.value)}
                  className="w-40"
                />
              </div>
            </>
          ) : null}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={exportSales}>
              <Download className="h-4 w-4" />
              Sales CSV
            </Button>
            <Button variant="outline" size="sm" onClick={exportItems}>
              <Download className="h-4 w-4" />
              Items CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="space-y-4">
          <LoadingSkeleton variant="stats" count={4} />
          <LoadingSkeleton variant="cards" count={2} />
        </div>
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : report && derived ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total sales"
              value={formatINR(report.totalSalesPaise)}
              hint={report.rangeLabel}
              trend={{
                value: `${derived.pct >= 0 ? "+" : ""}${derived.pct}% vs previous`,
                direction: derived.diff > 0 ? "up" : derived.diff < 0 ? "down" : "flat",
              }}
              icon={<IndianRupee className="h-5 w-5" />}
            />
            <StatCard
              label="Orders"
              value={report.orders}
              hint={`Avg order ${formatINR(report.averageOrderValuePaise)}`}
              icon={<Receipt className="h-5 w-5" />}
            />
            <StatCard
              label="Busiest hour"
              value={derived.busiest.orders ? derived.busiest.hour : "—"}
              hint={`${derived.busiest.orders} orders`}
              icon={<Clock className="h-5 w-5" />}
            />
            <StatCard
              label="Top item"
              value={derived.topItem ? derived.topItem.units : 0}
              hint={derived.topItem ? derived.topItem.name : "No sales yet"}
              icon={<TrendingUp className="h-5 w-5" />}
            />
          </div>

          <ChartCard
            title="Sales per day"
            description={`${report.rangeLabel} · compared with ${formatINR(report.previousTotalSalesPaise)} previous`}
            height={260}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.salesPerDay} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} interval="preserveStartEnd" />
                <YAxis
                  tickFormatter={(value) => formatINRCompact(Number(value))}
                  tickLine={false}
                  axisLine={false}
                  fontSize={12}
                  width={64}
                />
                <Tooltip formatter={(value) => formatINR(Number(value))} cursor={{ fill: "hsl(var(--muted))" }} />
                <Bar dataKey="salesPaise" name="Sales" fill="hsl(var(--brand))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard title="Orders per hour" description="Find your rush times" className="lg:col-span-2" height={240}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.ordersPerHour} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="hour" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={40} />
                  <Tooltip formatter={(value) => `${value} orders`} cursor={{ fill: "hsl(var(--muted))" }} />
                  <Bar dataKey="orders" name="Orders" fill="hsl(var(--brand))" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Payment methods</CardTitle>
                <CardDescription>Share of sales</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {report.paymentMethods.map((row) => {
                  const share = paymentTotal ? Math.round((row.valuePaise / paymentTotal) * 100) : 0;
                  return (
                    <div key={row.method} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{row.method}</span>
                        <span className="tabular-nums text-muted-foreground">{formatINR(row.valuePaise)}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${share}%` }} />
                      </div>
                      <p className="text-xs text-muted-foreground">{share}% of sales</p>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard title="Item-wise sales" description="Units sold in the range" className="lg:col-span-2" height={280}>
              {topItems.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topItems} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
                    <CartesianGrid horizontal={false} strokeDasharray="3 3" className="stroke-border" />
                    <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                    <YAxis type="category" dataKey="name" width={120} tickLine={false} axisLine={false} fontSize={12} />
                    <Tooltip formatter={(value) => `${value} sold`} cursor={{ fill: "hsl(var(--muted))" }} />
                    <Bar dataKey="units" name="Units" fill="hsl(var(--brand))" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted-foreground">
                  No sales in this range.
                </div>
              )}
            </ChartCard>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Gift className="h-4 w-4 text-brand" />
                  Loyalty report
                </CardTitle>
                <CardDescription>Program activity in the range</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Stamps given</span>
                  <span className="font-semibold tabular-nums">{report.loyalty.stampsGiven}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Rewards earned</span>
                  <span className="font-semibold tabular-nums">{report.loyalty.rewardsEarned}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Rewards redeemed</span>
                  <span className="font-semibold tabular-nums">{report.loyalty.rewardsRedeemed}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Rewards expired</span>
                  <span className="font-semibold tabular-nums">{report.loyalty.rewardsExpired}</span>
                </div>
                <div className="flex items-center justify-between border-t pt-3 text-sm">
                  <span className="text-muted-foreground">Given free</span>
                  <span className="font-semibold tabular-nums">{formatINR(report.loyalty.rewardsGivenValuePaise)}</span>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Best and slowest sellers</CardTitle>
              <CardDescription>Top and bottom items by units in the range</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-lg border p-3">
                <div className="grid h-10 w-10 place-items-center rounded-lg bg-brand/10 text-brand">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Top seller</p>
                  <p className="truncate font-medium">{derived.topItem ? derived.topItem.name : "—"}</p>
                  <p className="text-xs text-muted-foreground">
                    {derived.topItem ? `${derived.topItem.units} sold · ${formatINR(derived.topItem.salesPaise)}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-lg border p-3">
                <div className="grid h-10 w-10 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <TrendingDown className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">Slowest seller</p>
                  <p className="truncate font-medium">{derived.bottomItem ? derived.bottomItem.name : "—"}</p>
                  <p className="text-xs text-muted-foreground">
                    {derived.bottomItem
                      ? `${derived.bottomItem.units} sold · ${formatINR(derived.bottomItem.salesPaise)}`
                      : ""}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

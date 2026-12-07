import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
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
import { CalendarCheck, Gift, IndianRupee, ShoppingBag, UtensilsCrossed } from "lucide-react";
import type { BusinessSettings, DashboardStats, Order } from "@/types";
import { rangeFromPreset, reportService } from "@/services/reportService";
import { orderService } from "@/services/orderService";
import { businessService } from "@/services/businessService";
import { activeBusinessId, businessName } from "@/services/context";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { ChartCard } from "@/components/shared/ChartCard";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { formatINR, formatINRCompact } from "@/lib/format";
import { errorMessage, formatTime } from "@/lib/helpers";

const LATEST_ORDER_COLUMNS: DataTableColumn<Order>[] = [
  {
    key: "token",
    header: "Token",
    cell: (order) => <span className="font-semibold tabular-nums">#{order.tokenNumber}</span>,
    sortValue: (order) => order.tokenNumber,
  },
  {
    key: "time",
    header: "Time",
    cell: (order) => formatTime(order.paidAt ?? order.createdAt),
    sortValue: (order) => new Date(order.paidAt ?? order.createdAt).getTime(),
  },
  {
    key: "customer",
    header: "Customer",
    cell: (order) => (
      <span className="tabular-nums text-muted-foreground">{order.customerPhone}</span>
    ),
    className: "hidden sm:table-cell",
  },
  {
    key: "total",
    header: "Total",
    align: "right",
    cell: (order) => <span className="tabular-nums">{formatINR(order.totalPaise)}</span>,
    sortValue: (order) => order.totalPaise,
  },
  {
    key: "status",
    header: "Status",
    cell: (order) => <StatusBadge kind="order" status={order.status} />,
  },
];

/** Owner dashboard (section 7.3): today's numbers, charts, latest orders and quick actions. */
export default function DashboardPage() {
  const businessId = activeBusinessId();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [latest, setLatest] = useState<Order[]>([]);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingAccepting, setSavingAccepting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashboard, orders, business] = await Promise.all([
        reportService.getDashboard(rangeFromPreset("7d")),
        orderService.listOrders({}),
        businessService.getSettings(businessId),
      ]);
      setStats(dashboard);
      setLatest(orders.slice(0, 5));
      setSettings(business);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleAccepting = async (value: boolean) => {
    if (!settings) return;
    setSavingAccepting(true);
    try {
      await businessService.setAcceptingOrders(settings.businessId, value);
      setSettings((prev) => (prev ? { ...prev, acceptingOrders: value } : prev));
      toast.success(value ? "Ordering is open" : "Ordering paused");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingAccepting(false);
    }
  };

  const paymentTotal = useMemo(
    () => (stats ? stats.paymentSplit.reduce((sum, row) => sum + row.valuePaise, 0) : 0),
    [stats],
  );

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle={`Today at ${businessName(businessId)}`}
        help="A live snapshot of today's sales, popular items and recent orders."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <Switch
                checked={settings?.acceptingOrders ?? false}
                disabled={!settings || savingAccepting}
                onCheckedChange={(value) => void toggleAccepting(value)}
                aria-label="Accepting orders"
              />
              {settings?.acceptingOrders ? "Ordering open" : "Ordering paused"}
            </label>
            <Button asChild>
              <Link to="/admin/availability">
                <CalendarCheck className="h-4 w-4" />
                Set today's menu
              </Link>
            </Button>
          </div>
        }
      />

      {loading ? (
        <div className="space-y-4">
          <LoadingSkeleton variant="stats" count={4} />
          <LoadingSkeleton variant="cards" count={2} />
        </div>
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : stats ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Orders today"
              value={stats.ordersToday}
              hint={`Avg order ${formatINR(stats.averageOrderValuePaise)}`}
              icon={<ShoppingBag className="h-5 w-5" />}
            />
            <StatCard
              label="Sales today"
              value={formatINR(stats.salesTodayPaise)}
              hint={`Best seller: ${stats.bestSeller}`}
              icon={<IndianRupee className="h-5 w-5" />}
            />
            <StatCard
              label="Shawarmas sold"
              value={stats.shawarmasSold}
              hint="Loyalty items today"
              icon={<UtensilsCrossed className="h-5 w-5" />}
            />
            <StatCard
              label="Free rewards redeemed"
              value={stats.rewardsRedeemedToday}
              hint={`${formatINR(stats.rewardsGivenTodayPaise)} given away`}
              icon={<Gift className="h-5 w-5" />}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <ChartCard
              title="Sales last 7 days"
              description="Paid orders, excluding cancellations and refunds"
              className="lg:col-span-2"
              height={260}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.salesLast7Days} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis
                    tickFormatter={(value) => formatINRCompact(Number(value))}
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                    width={64}
                  />
                  <Tooltip
                    formatter={(value) => formatINR(Number(value))}
                    cursor={{ fill: "hsl(var(--muted))" }}
                  />
                  <Bar dataKey="salesPaise" name="Sales" fill="hsl(var(--brand))" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Payment methods</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {stats.paymentSplit.map((row) => {
                  const share = paymentTotal ? Math.round((row.valuePaise / paymentTotal) * 100) : 0;
                  return (
                    <div key={row.method} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{row.method}</span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatINR(row.valuePaise)}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${share}%` }}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground">{share}% of sales this week</p>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>

          <ChartCard
            title="Top selling items"
            description="Units sold in the last 7 days"
            height={280}
          >
            {stats.topItems.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.topItems}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                >
                  <CartesianGrid horizontal={false} strokeDasharray="3 3" className="stroke-border" />
                  <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={120}
                    tickLine={false}
                    axisLine={false}
                    fontSize={12}
                  />
                  <Tooltip
                    formatter={(value) => `${value} sold`}
                    cursor={{ fill: "hsl(var(--muted))" }}
                  />
                  <Bar dataKey="units" name="Units" fill="hsl(var(--brand))" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-sm text-muted-foreground">
                No sales yet this week.
              </div>
            )}
          </ChartCard>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Latest orders</CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={LATEST_ORDER_COLUMNS}
                data={latest}
                getRowId={(order) => order.id}
                pageSize={5}
                emptyTitle="No orders yet"
                emptyDescription="Today's orders will show up here as they come in."
                actions={
                  <Button asChild variant="outline" size="sm">
                    <Link to="/admin/orders">View all orders</Link>
                  </Button>
                }
              />
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}

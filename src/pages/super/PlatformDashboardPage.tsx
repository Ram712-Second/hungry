import { useCallback, useEffect, useState } from "react";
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
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Receipt,
  Store,
} from "lucide-react";
import type { PlatformStats } from "@/types";
import { superService } from "@/services/superService";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { ChartCard } from "@/components/shared/ChartCard";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/lib/format";
import { daysUntil, errorMessage, formatDateShort } from "@/lib/helpers";

/** Platform dashboard (section 8.1): platform-wide stats, charts and watchlists. */
export default function PlatformDashboardPage() {
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await superService.platformStats();
      setStats(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const approve = async (id: string, name: string) => {
    setApprovingId(id);
    try {
      await superService.setBusinessStatus(id, "active");
      toast.success(`${name} approved`);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setApprovingId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Platform dashboard" subtitle="Activity across every business" />
        <LoadingSkeleton variant="stats" count={5} />
        <LoadingSkeleton variant="cards" count={2} />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="space-y-6">
        <PageHeader title="Platform dashboard" subtitle="Activity across every business" />
        <ErrorState description={error ?? "We couldn't load platform stats."} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform dashboard"
        subtitle="Activity across every business"
        help="Platform-wide sales, growth and the accounts that need your attention."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label="Businesses"
          value={stats.totalBusinesses}
          hint={`${stats.awaitingApproval.length} awaiting approval`}
          icon={<Building2 className="h-5 w-5" />}
        />
        <StatCard label="Active outlets" value={stats.activeOutlets} hint="Across all businesses" icon={<Store className="h-5 w-5" />} />
        <StatCard label="Orders today" value={stats.ordersToday} hint="Platform-wide" icon={<Receipt className="h-5 w-5" />} />
        <StatCard
          label="Platform sales"
          value={formatINR(stats.platformSalesPaise)}
          hint="All-time paid orders"
          icon={<IndianRupee className="h-5 w-5" />}
        />
        <StatCard
          label="Subscription income"
          value={formatINR(stats.monthlySubscriptionPaise)}
          hint="Per month, active plans"
          icon={<CreditCard className="h-5 w-5" />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="New businesses per month" description="Signups over the last 6 months" height={240}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.newBusinessesPerMonth} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={32} />
              <Tooltip formatter={(value) => `${value} businesses`} cursor={{ fill: "hsl(var(--muted))" }} />
              <Bar dataKey="count" name="New businesses" fill="hsl(var(--brand))" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Orders per day" description="Paid orders across the platform, last 7 days" height={240}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.ordersPerDay} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={32} />
              <Tooltip formatter={(value) => `${value} orders`} cursor={{ fill: "hsl(var(--muted))" }} />
              <Bar dataKey="orders" name="Orders" fill="hsl(var(--brand))" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-brand" />
              Awaiting approval
            </CardTitle>
            <CardDescription>New businesses to review</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {stats.awaitingApproval.length === 0 ? (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                Nothing waiting — you are all caught up.
              </p>
            ) : (
              stats.awaitingApproval.map((business) => (
                <div key={business.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{business.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {business.highlight ?? "New signup"} · joined {formatDateShort(business.createdAt)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => void approve(business.id, business.name)}
                    disabled={approvingId === business.id}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="h-4 w-4 text-brand" />
              Subscriptions ending soon
            </CardTitle>
            <CardDescription>Renewals within 14 days</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {stats.subscriptionsEndingSoon.length === 0 ? (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                No renewals in the next two weeks.
              </p>
            ) : (
              stats.subscriptionsEndingSoon.map((sub) => {
                const days = daysUntil(sub.renewsOn);
                return (
                  <div key={sub.businessId} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{sub.businessName}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {sub.planName} · {formatDateShort(sub.renewsOn)}
                      </p>
                    </div>
                    <StatusBadge
                      kind="subscription"
                      status={sub.status}
                      className="shrink-0"
                    />
                    <span className="shrink-0 text-xs font-medium text-muted-foreground">
                      {days === 0 ? "today" : `in ${days}d`}
                    </span>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
            <div>
              <CardTitle className="text-base">Top businesses</CardTitle>
              <CardDescription>By sales this month</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/super/businesses">
                View all
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {stats.topBusinesses.map((business, index) => (
              <div key={business.name} className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">
                    {index + 1}
                  </span>
                  <span className="truncate font-medium">{business.name}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-medium tabular-nums">{formatINR(business.salesThisMonthPaise)}</span>
                  <span className="block text-xs text-muted-foreground">{business.orders} orders</span>
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

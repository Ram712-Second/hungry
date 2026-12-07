import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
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
import { ArrowLeft, Ban, CheckCircle2, Eye, IndianRupee, Receipt, Save, Store } from "lucide-react";
import type { AuditLog, Business, BusinessSettings, Plan } from "@/types";
import { superService, type BusinessRow, type SubscriptionRow } from "@/services/superService";
import { businessService } from "@/services/businessService";
import { StatCard } from "@/components/shared/StatCard";
import { ChartCard } from "@/components/shared/ChartCard";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ToggleRow } from "@/components/shared/ToggleRow";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatINR, formatINRCompact } from "@/lib/format";
import { errorMessage, formatDate, formatTime } from "@/lib/helpers";

const ACTIVITY_COLUMNS: DataTableColumn<AuditLog>[] = [
  {
    key: "when",
    header: "When",
    cell: (row) => (
      <span className="text-muted-foreground">
        {formatDate(row.at)} · {formatTime(row.at)}
      </span>
    ),
    sortValue: (row) => new Date(row.at).getTime(),
  },
  { key: "actor", header: "Who", cell: (row) => row.actor },
  { key: "action", header: "Action", cell: (row) => <span className="font-medium">{row.action}</span> },
  {
    key: "details",
    header: "Details",
    cell: (row) => <span className="text-muted-foreground">{row.details}</span>,
    className: "hidden md:table-cell",
  },
];

/** Business detail (section 8.3): overview, billing, feature flags, settings snapshot, activity. */
export default function BusinessDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [business, setBusiness] = useState<BusinessRow | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionRow | null>(null);
  const [settings, setSettings] = useState<BusinessSettings | null>(null);
  const [activity, setActivity] = useState<AuditLog[]>([]);
  const [trend, setTrend] = useState<{ date: string; label: string; orders: number; salesPaise: number }[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [found, planRows, subs, logs, trendRows] = await Promise.all([
        superService.getBusiness(id),
        superService.listPlans(),
        superService.listSubscriptions(),
        superService.listAuditLogs(),
        superService.businessSalesTrend(id),
      ]);
      setBusiness(found);
      setPlans(planRows);
      setSubscription(subs.find((s) => s.businessId === id) ?? null);
      setActivity(logs.filter((log) => log.businessId === id));
      setTrend(trendRows);

      try {
        setSettings(await businessService.getSettings(id));
      } catch {
        setSettings(null);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const currentPlan = useMemo(
    () => (business ? plans.find((p) => p.id === business.planId) ?? null : null),
    [business, plans],
  );

  const setStatus = async (next: Business["status"], message: string) => {
    if (!business) return;
    setBusy(true);
    try {
      const updated = await superService.setBusinessStatus(business.id, next);
      setBusiness((prev) => (prev ? { ...prev, ...updated } : prev));
      toast.success(message);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleFlag = async (key: keyof Business["featureFlags"], value: boolean) => {
    if (!business) return;
    const next: Business = { ...business, featureFlags: { ...business.featureFlags, [key]: value } };
    setBusiness((prev) => (prev ? { ...prev, featureFlags: next.featureFlags } : prev));
    try {
      await superService.saveBusiness(next);
      toast.success("Feature flags updated");
    } catch (err) {
      toast.error(errorMessage(err));
      await load();
    }
  };

  const changePlan = async (planId: string) => {
    if (!business || !subscription) return;
    const plan = plans.find((p) => p.id === planId);
    if (!plan) return;
    setBusy(true);
    try {
      await superService.saveBusiness({ ...business, planId });
      await superService.saveSubscription({ ...subscription, planId, amountDuePaise: plan.pricePaiseMonthly });
      toast.success(`Plan changed to ${plan.name}`);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton variant="stats" count={4} />
        <LoadingSkeleton variant="cards" count={2} />
      </div>
    );
  }

  if (error) {
    return <ErrorState description={error} onRetry={() => void load()} />;
  }

  if (!business) {
    return (
      <EmptyState
        title="Business not found"
        description="It may have been deleted."
        action={
          <Button asChild variant="outline">
            <Link to="/super/businesses">
              <ArrowLeft className="h-4 w-4" />
              Back to businesses
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate("/super/businesses")} aria-label="Back">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <img src={business.logoUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl font-semibold tracking-tight sm:text-2xl">{business.name}</h1>
              <StatusBadge kind="business" status={business.status} />
            </div>
            <p className="text-sm text-muted-foreground">
              /m/{business.slug} · joined {formatDate(business.createdAt)} · {business.outletCount} outlet
              {business.outletCount === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {business.status !== "active" ? (
            <Button onClick={() => void setStatus("active", `${business.name} approved`)} disabled={busy}>
              <CheckCircle2 className="h-4 w-4" />
              Approve
            </Button>
          ) : (
            <Button
              variant="destructive"
              onClick={() => void setStatus("suspended", `${business.name} suspended`)}
              disabled={busy}
            >
              <Ban className="h-4 w-4" />
              Suspend
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => toast.info("Owner view is a demo stub — sign in as the owner to use /admin.")}
          >
            <Eye className="h-4 w-4" />
            View as owner
          </Button>
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="flex h-auto w-full flex-wrap justify-start">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="billing">Plan and billing</TabsTrigger>
          <TabsTrigger value="features">Feature flags</TabsTrigger>
          <TabsTrigger value="settings">Settings snapshot</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Sales this month"
              value={formatINR(business.salesThisMonthPaise)}
              icon={<IndianRupee className="h-5 w-5" />}
            />
            <StatCard label="Orders this month" value={business.ordersThisMonth} icon={<Receipt className="h-5 w-5" />} />
            <StatCard label="Outlets" value={business.outletCount} icon={<Store className="h-5 w-5" />} />
            <StatCard label="Plan" value={business.planName} hint={currentPlan ? formatINR(currentPlan.pricePaiseMonthly) + " / month" : undefined} />
          </div>

          <ChartCard title="Sales trend" description="Paid sales over the last 7 days" height={260}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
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
        </TabsContent>

        <TabsContent value="billing" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Plan</CardTitle>
              <CardDescription>Change the plan this business is on.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium" htmlFor="detail-plan">
                    Current plan
                  </label>
                  <Select value={business.planId} onValueChange={(value) => void changePlan(value)} disabled={busy}>
                    <SelectTrigger id="detail-plan">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {plans.map((plan) => (
                        <SelectItem key={plan.id} value={plan.id}>
                          {plan.name} · {formatINR(plan.pricePaiseMonthly)} / month
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {currentPlan ? (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">What is included</p>
                    <ul className="space-y-1 text-sm text-muted-foreground">
                      {currentPlan.features.map((feature) => (
                        <li key={feature}>{feature}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Subscription</CardTitle>
              <CardDescription>Amounts and renewal</CardDescription>
            </CardHeader>
            <CardContent>
              {subscription ? (
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-lg border p-3">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Status</p>
                    <div className="mt-1">
                      <StatusBadge kind="subscription" status={subscription.status} />
                    </div>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Amount due</p>
                    <p className="mt-1 font-heading text-lg font-semibold tabular-nums">
                      {formatINR(subscription.amountDuePaise)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Amount paid</p>
                    <p className="mt-1 font-heading text-lg font-semibold tabular-nums">
                      {formatINR(subscription.amountPaidPaise)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-3 sm:col-span-3">
                    <p className="text-xs uppercase tracking-wide text-muted-foreground">Renews on</p>
                    <p className="mt-1 font-medium">{formatDate(subscription.renewsOn)}</p>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No subscription record for this business.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Payment history</CardTitle>
              <CardDescription>Billing events for this business</CardDescription>
            </CardHeader>
            <CardContent>
              {activity.filter((log) => log.actionType === "billing").length ? (
                <DataTable
                  columns={ACTIVITY_COLUMNS}
                  data={activity.filter((log) => log.actionType === "billing")}
                  getRowId={(row) => row.id}
                  pageSize={5}
                />
              ) : (
                <p className="text-sm text-muted-foreground">No billing events recorded yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="features" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Feature flags</CardTitle>
              <CardDescription>Turn platform features on or off for this business. Changes save immediately.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <ToggleRow
                label="Loyalty program"
                description="Stamps, rewards and the loyalty card."
                checked={business.featureFlags.loyalty}
                onCheckedChange={(value) => void toggleFlag("loyalty", value)}
              />
              <ToggleRow
                label="Custom branding"
                description="Let the business set its own logo and brand colour."
                checked={business.featureFlags.customBranding}
                onCheckedChange={(value) => void toggleFlag("customBranding", value)}
              />
              <ToggleRow
                label="Reports"
                description="Sales, item-wise and loyalty reports."
                checked={business.featureFlags.reports}
                onCheckedChange={(value) => void toggleFlag("reports", value)}
              />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col gap-2 pb-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <CardTitle className="text-base">Settings snapshot</CardTitle>
                <CardDescription>A read-only copy of the owner's settings.</CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => toast.info("Override saved (demo). The snapshot is read-only in this build.")}
              >
                <Save className="h-4 w-4" />
                Override settings
              </Button>
            </CardHeader>
            <CardContent>
              {settings ? (
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border p-3">
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">Brand colour</dt>
                    <dd className="mt-1 flex items-center gap-2">
                      <span className="h-4 w-4 rounded-full border" style={{ backgroundColor: settings.brandColor }} />
                      <span className="font-mono text-sm uppercase">{settings.brandColor}</span>
                    </dd>
                  </div>
                  <div className="rounded-lg border p-3">
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">Accepting orders</dt>
                    <dd className="mt-1 font-medium">{settings.acceptingOrders ? "Yes" : "No"}</dd>
                  </div>
                  <div className="rounded-lg border p-3">
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">Payments</dt>
                    <dd className="mt-1">
                      {settings.paymentConnected ? (
                        <Badge className="bg-status-ready/15 text-status-ready hover:bg-status-ready/15">Connected</Badge>
                      ) : (
                        <Badge variant="secondary">Not connected</Badge>
                      )}
                    </dd>
                  </div>
                  <div className="rounded-lg border p-3">
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">Unpaid-order timeout</dt>
                    <dd className="mt-1 font-medium">{settings.unpaidOrderTimeoutMinutes} minutes</dd>
                  </div>
                  <div className="rounded-lg border p-3 sm:col-span-2">
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">Pickup instructions</dt>
                    <dd className="mt-1 text-sm">{settings.pickupInstructions}</dd>
                  </div>
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">This business has not set up its settings yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="activity" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Activity</CardTitle>
              <CardDescription>Audit trail for this business</CardDescription>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={ACTIVITY_COLUMNS}
                data={activity}
                getRowId={(row) => row.id}
                pageSize={8}
                emptyTitle="No activity yet"
                emptyDescription="Actions for this business will show up here."
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

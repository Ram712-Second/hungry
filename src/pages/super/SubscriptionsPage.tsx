import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  IndianRupee,
  MoreHorizontal,
  RefreshCw,
  Repeat,
  Wallet,
} from "lucide-react";
import type { Plan, SubscriptionStatus } from "@/types";
import { superService, type SubscriptionRow } from "@/services/superService";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FormField } from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatINR } from "@/lib/format";
import { addDays, daysUntil, errorMessage, formatDate } from "@/lib/helpers";

type StatusFilter = SubscriptionStatus | "all";

/** Subscriptions (section 8.5): renewals, trials and overdue accounts. */
export default function SubscriptionsPage() {
  const [rows, setRows] = useState<SubscriptionRow[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [busy, setBusy] = useState(false);

  const [changeTarget, setChangeTarget] = useState<SubscriptionRow | null>(null);
  const [newPlanId, setNewPlanId] = useState("");
  const [confirm, setConfirm] = useState<{ kind: "extend" | "paid"; sub: SubscriptionRow } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [subs, planRows] = await Promise.all([superService.listSubscriptions(), superService.listPlans()]);
      setRows(subs);
      setPlans(planRows);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = useMemo(
    () => ({
      due: rows.reduce((sum, row) => sum + row.amountDuePaise, 0),
      paid: rows.reduce((sum, row) => sum + row.amountPaidPaise, 0),
      overdue: rows.filter((row) => row.status === "overdue").reduce((sum, row) => sum + row.amountDuePaise, 0),
    }),
    [rows],
  );

  const filtered = status === "all" ? rows : rows.filter((row) => row.status === status);

  const openChangePlan = (sub: SubscriptionRow) => {
    setChangeTarget(sub);
    setNewPlanId(sub.planId);
  };

  const changePlan = async () => {
    if (!changeTarget) return;
    const plan = plans.find((p) => p.id === newPlanId);
    if (!plan) return;
    setBusy(true);
    try {
      await superService.saveSubscription({ ...changeTarget, planId: plan.id, amountDuePaise: plan.pricePaiseMonthly });
      toast.success(`${changeTarget.businessName} moved to ${plan.name}`);
      setChangeTarget(null);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const extendTrial = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      await superService.saveSubscription({
        ...confirm.sub,
        status: "trial",
        renewsOn: addDays(new Date(), 7).toISOString(),
      });
      toast.success(`Trial extended for ${confirm.sub.businessName}`);
      setConfirm(null);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const markPaid = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      await superService.saveSubscription({
        ...confirm.sub,
        status: "active",
        amountPaidPaise: confirm.sub.amountDuePaise,
      });
      toast.success(`Marked paid for ${confirm.sub.businessName}`);
      setConfirm(null);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const columns: DataTableColumn<SubscriptionRow>[] = [
    {
      key: "business",
      header: "Business",
      cell: (row) => <span className="font-medium">{row.businessName}</span>,
      sortValue: (row) => row.businessName.toLowerCase(),
    },
    { key: "plan", header: "Plan", cell: (row) => row.planName, sortValue: (row) => row.planName },
    {
      key: "due",
      header: "Amount due",
      align: "right",
      cell: (row) => <span className="tabular-nums">{formatINR(row.amountDuePaise)}</span>,
      sortValue: (row) => row.amountDuePaise,
    },
    {
      key: "paid",
      header: "Amount paid",
      align: "right",
      className: "hidden sm:table-cell",
      cell: (row) => <span className="tabular-nums text-muted-foreground">{formatINR(row.amountPaidPaise)}</span>,
      sortValue: (row) => row.amountPaidPaise,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <StatusBadge kind="subscription" status={row.status} />,
      sortValue: (row) => row.status,
    },
    {
      key: "renews",
      header: "Renews on",
      cell: (row) => {
        const days = daysUntil(row.renewsOn);
        return (
          <span className="whitespace-nowrap text-muted-foreground">
            {formatDate(row.renewsOn)}
            <span className="ml-1 text-xs">
              ({days < 0 ? `${Math.abs(days)}d ago` : days === 0 ? "today" : `in ${days}d`})
            </span>
          </span>
        );
      },
      sortValue: (row) => new Date(row.renewsOn).getTime(),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscriptions"
        subtitle="Renewals, trials and overdue accounts"
        help="Change plans, extend trials and settle payments across every business."
        actions={
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Amount due" value={formatINR(totals.due)} icon={<IndianRupee className="h-5 w-5" />} />
        <StatCard label="Amount paid" value={formatINR(totals.paid)} icon={<Wallet className="h-5 w-5" />} />
        <StatCard
          label="Overdue total"
          value={formatINR(totals.overdue)}
          hint="Across overdue accounts"
          icon={<AlertTriangle className="h-5 w-5" />}
        />
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        getRowId={(row) => row.businessId}
        loading={loading}
        error={error}
        onRetry={() => void load()}
        filters={
          <Select value={status} onValueChange={(value) => setStatus(value as StatusFilter)}>
            <SelectTrigger className="w-full sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="trial">Trial</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="overdue">Overdue</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
        }
        emptyTitle="No subscriptions found"
        emptyDescription="Try a different status filter."
        rowActions={(row) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Subscription actions">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => openChangePlan(row)}>
                <Repeat className="h-4 w-4" />
                Change plan
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirm({ kind: "extend", sub: row })}>
                <CalendarPlus className="h-4 w-4" />
                Extend trial
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirm({ kind: "paid", sub: row })}>
                <CheckCircle2 className="h-4 w-4" />
                Mark paid
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      />

      <Dialog
        open={Boolean(changeTarget)}
        onOpenChange={(open) => {
          if (!open) setChangeTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Change plan</DialogTitle>
            <DialogDescription>
              {changeTarget ? `Move ${changeTarget.businessName} to a different plan.` : ""}
            </DialogDescription>
          </DialogHeader>
          <FormField label="Plan" htmlFor="sub-plan">
            <Select value={newPlanId} onValueChange={setNewPlanId}>
              <SelectTrigger id="sub-plan">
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
          </FormField>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setChangeTarget(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void changePlan()} disabled={busy || !newPlanId}>
              Change plan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={confirm?.kind === "paid" ? "Mark this subscription paid?" : "Extend this trial?"}
        description={
          confirm ? (
            confirm.kind === "paid" ? (
              <span>
                Record {formatINR(confirm.sub.amountDuePaise)} as paid for{" "}
                <span className="font-semibold">{confirm.sub.businessName}</span>.
              </span>
            ) : (
              <span>
                <span className="font-semibold">{confirm.sub.businessName}</span>&apos;s trial will be extended by 7
                days.
              </span>
            )
          ) : null
        }
        confirmLabel={confirm?.kind === "paid" ? "Mark paid" : "Extend 7 days"}
        loading={busy}
        onConfirm={() => (confirm?.kind === "paid" ? void markPaid() : void extendTrial())}
      />
    </div>
  );
}

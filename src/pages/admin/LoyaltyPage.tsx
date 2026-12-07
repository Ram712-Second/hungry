import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Gift, History, Save, Sparkles } from "lucide-react";
import type { LoyaltyChangeLog, LoyaltySettings, RewardScope, SalesReport } from "@/types";
import { loyaltyService } from "@/services/loyaltyService";
import { rangeFromPreset, reportService } from "@/services/reportService";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { FormField } from "@/components/shared/FormField";
import { StampCard } from "@/components/customer/StampCard";
import { ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatINR } from "@/lib/format";
import { errorMessage, formatDate, formatTime } from "@/lib/helpers";
import { LOYALTY_LIMITS } from "@/lib/constants";

const SCOPE_OPTIONS: { value: RewardScope; label: string; description: string }[] = [
  { value: "any_loyalty_item", label: "Any loyalty item", description: "Any loyalty item can be the free one." },
  { value: "cheapest_only", label: "Cheapest only", description: "Only the cheapest loyalty item is free." },
  { value: "selected_items", label: "Selected items", description: "Only items you pick can be free." },
];

const schema = z.object({
  enabled: z.boolean(),
  target: z.coerce
    .number({ invalid_type_error: "Enter a number" })
    .int("Use whole numbers")
    .min(LOYALTY_LIMITS.targetMin, `Minimum is ${LOYALTY_LIMITS.targetMin}`)
    .max(LOYALTY_LIMITS.targetMax, `Maximum is ${LOYALTY_LIMITS.targetMax}`),
  dailyCap: z.coerce
    .number({ invalid_type_error: "Enter a number" })
    .int("Use whole numbers")
    .min(LOYALTY_LIMITS.dailyCapMin, `Minimum is ${LOYALTY_LIMITS.dailyCapMin}`)
    .max(LOYALTY_LIMITS.dailyCapMax, `Maximum is ${LOYALTY_LIMITS.dailyCapMax}`),
  neverExpires: z.boolean(),
  rewardExpiryDays: z.coerce
    .number({ invalid_type_error: "Enter a number" })
    .int("Use whole numbers")
    .min(LOYALTY_LIMITS.rewardExpiryMin, `Minimum is ${LOYALTY_LIMITS.rewardExpiryMin} day`)
    .max(LOYALTY_LIMITS.rewardExpiryMax, `Maximum is ${LOYALTY_LIMITS.rewardExpiryMax} days`),
  rewardScope: z.enum(["any_loyalty_item", "cheapest_only", "selected_items"]),
  freeItemsEarnStamps: z.boolean(),
  requireOtpOnRedeem: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

function ordinal(n: number): string {
  const suffixes = ["th", "st", "nd", "rd"];
  const value = n % 100;
  return `${n}${suffixes[(value - 20) % 10] ?? suffixes[value] ?? suffixes[0]}`;
}

const HISTORY_COLUMNS: DataTableColumn<LoyaltyChangeLog>[] = [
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
  { key: "actor", header: "Changed by", cell: (row) => row.actor },
  { key: "field", header: "Setting", cell: (row) => <span className="font-medium">{row.field}</span> },
  {
    key: "change",
    header: "Change",
    cell: (row) => (
      <span className="text-sm">
        <span className="text-muted-foreground line-through">{row.oldValue}</span>
        <span className="mx-1.5 text-muted-foreground">→</span>
        <span className="font-medium">{row.newValue}</span>
      </span>
    ),
  },
];

/** Loyalty settings page (section 7.7): rules, live preview, plain summary and change history. */
export default function LoyaltyPage() {
  const [settings, setSettings] = useState<LoyaltySettings | null>(null);
  const [history, setHistory] = useState<LoyaltyChangeLog[]>([]);
  const [report, setReport] = useState<SalesReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<LoyaltySettings | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      enabled: true,
      target: LOYALTY_LIMITS.defaults.target,
      dailyCap: LOYALTY_LIMITS.defaults.dailyCap,
      neverExpires: false,
      rewardExpiryDays: LOYALTY_LIMITS.defaults.rewardExpiryDays,
      rewardScope: "any_loyalty_item",
      freeItemsEarnStamps: false,
      requireOtpOnRedeem: false,
    },
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [current, logs, monthly] = await Promise.all([
        loyaltyService.getSettings(),
        loyaltyService.getChangeHistory(),
        reportService.getSalesReport(rangeFromPreset("30d")),
      ]);
      setSettings(current);
      setHistory(logs);
      setReport(monthly);
      reset({
        enabled: current.enabled,
        target: current.target,
        dailyCap: current.dailyCap,
        neverExpires: current.rewardExpiryDays === null,
        rewardExpiryDays: current.rewardExpiryDays ?? LOYALTY_LIMITS.defaults.rewardExpiryDays,
        rewardScope: current.rewardScope,
        freeItemsEarnStamps: current.freeItemsEarnStamps,
        requireOtpOnRedeem: current.requireOtpOnRedeem,
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [reset]);

  useEffect(() => {
    void load();
  }, [load]);

  const values = watch();
  const previewTarget = Math.max(1, Number(values.target) || LOYALTY_LIMITS.defaults.target);
  const previewCap = Math.max(1, Number(values.dailyCap) || LOYALTY_LIMITS.defaults.dailyCap);
  const neverExpires = values.neverExpires;
  const previewExpiry = Number(values.rewardExpiryDays) || LOYALTY_LIMITS.defaults.rewardExpiryDays;
  const scopeMeta = useMemo(
    () => SCOPE_OPTIONS.find((option) => option.value === values.rewardScope) ?? SCOPE_OPTIONS[0],
    [values.rewardScope],
  );

  const summary = `Customers get 1 free item after ${previewTarget} items, up to ${previewCap} per day count. Rewards last ${
    neverExpires ? "forever" : `${previewExpiry} days`
  }.`;

  const onSubmit = (form: FormValues) => {
    setPending({
      enabled: form.enabled,
      target: form.target,
      dailyCap: form.dailyCap,
      rewardExpiryDays: form.neverExpires ? null : form.rewardExpiryDays,
      rewardScope: form.rewardScope,
      freeItemsEarnStamps: form.freeItemsEarnStamps,
      requireOtpOnRedeem: form.requireOtpOnRedeem,
    });
  };

  const confirmSave = async () => {
    if (!pending) return;
    setSaving(true);
    try {
      const saved = await loyaltyService.saveSettings(pending);
      const logs = await loyaltyService.getChangeHistory();
      setSettings(saved);
      setHistory(logs);
      reset({
        enabled: saved.enabled,
        target: saved.target,
        dailyCap: saved.dailyCap,
        neverExpires: saved.rewardExpiryDays === null,
        rewardExpiryDays: saved.rewardExpiryDays ?? LOYALTY_LIMITS.defaults.rewardExpiryDays,
        rewardScope: saved.rewardScope,
        freeItemsEarnStamps: saved.freeItemsEarnStamps,
        requireOtpOnRedeem: saved.requireOtpOnRedeem,
      });
      setPending(null);
      toast.success("Loyalty settings saved");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Loyalty settings" subtitle="Reward rules for your customers" />
        <LoadingSkeleton variant="stats" count={4} />
        <LoadingSkeleton variant="list" count={5} />
      </div>
    );
  }

  if (error || !settings) {
    return (
      <div className="space-y-6">
        <PageHeader title="Loyalty settings" subtitle="Reward rules for your customers" />
        <ErrorState description={error ?? "We couldn't load the loyalty settings."} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Loyalty settings"
        subtitle="Reward rules for your customers"
        help="Turn the program on, set the target and caps, then preview how it looks to customers."
        actions={
          <Button onClick={handleSubmit(onSubmit)}>
            <Save className="h-4 w-4" />
            Save changes
          </Button>
        }
      />

      {report ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Rewards earned" value={report.loyalty.rewardsEarned} hint="This month" icon={<Gift className="h-5 w-5" />} />
          <StatCard label="Rewards redeemed" value={report.loyalty.rewardsRedeemed} hint="This month" />
          <StatCard label="Rewards expired" value={report.loyalty.rewardsExpired} hint="This month" />
          <StatCard
            label="Given free"
            value={formatINR(report.loyalty.rewardsGivenValuePaise)}
            hint="Total value this month"
          />
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Program rules</CardTitle>
            <CardDescription>Changes apply from now on; rewards already earned keep their old expiry.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
              <div className="space-y-0.5">
                <p className="text-sm font-medium">Loyalty program</p>
                <p className="text-xs text-muted-foreground">Turn the whole program on or off.</p>
              </div>
              <Switch
                checked={values.enabled}
                onCheckedChange={(checked) => setValue("enabled", checked, { shouldDirty: true })}
                aria-label="Loyalty enabled"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Target (items per reward)"
                htmlFor="loyalty-target"
                hint={`${LOYALTY_LIMITS.targetMin}–${LOYALTY_LIMITS.targetMax}`}
                error={errors.target?.message}
              >
                <Input
                  id="loyalty-target"
                  type="number"
                  min={LOYALTY_LIMITS.targetMin}
                  max={LOYALTY_LIMITS.targetMax}
                  disabled={!values.enabled}
                  {...register("target")}
                />
              </FormField>

              <FormField
                label="Daily cap"
                htmlFor="loyalty-cap"
                hint={`${LOYALTY_LIMITS.dailyCapMin}–${LOYALTY_LIMITS.dailyCapMax} stamps per day`}
                error={errors.dailyCap?.message}
              >
                <Input
                  id="loyalty-cap"
                  type="number"
                  min={LOYALTY_LIMITS.dailyCapMin}
                  max={LOYALTY_LIMITS.dailyCapMax}
                  disabled={!values.enabled}
                  {...register("dailyCap")}
                />
              </FormField>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">Rewards never expire</p>
                  <p className="text-xs text-muted-foreground">Leave off to set an expiry in days.</p>
                </div>
                <Switch
                  checked={neverExpires}
                  onCheckedChange={(checked) => setValue("neverExpires", checked, { shouldDirty: true })}
                  aria-label="Rewards never expire"
                />
              </div>
              <FormField
                label="Reward expiry (days)"
                htmlFor="loyalty-expiry"
                hint={`${LOYALTY_LIMITS.rewardExpiryMin}–${LOYALTY_LIMITS.rewardExpiryMax} days`}
                error={neverExpires ? undefined : errors.rewardExpiryDays?.message}
              >
                <Input
                  id="loyalty-expiry"
                  type="number"
                  min={LOYALTY_LIMITS.rewardExpiryMin}
                  max={LOYALTY_LIMITS.rewardExpiryMax}
                  disabled={!values.enabled || neverExpires}
                  {...register("rewardExpiryDays")}
                />
              </FormField>
            </div>

            <FormField label="Who can be free" htmlFor="loyalty-scope" hint={scopeMeta.description}>
              <Select
                value={values.rewardScope}
                onValueChange={(value) => setValue("rewardScope", value as RewardScope, { shouldDirty: true })}
              >
                <SelectTrigger id="loyalty-scope" disabled={!values.enabled}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCOPE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">Free items earn stamps</p>
                  <p className="text-xs text-muted-foreground">Off by default — free items do not count.</p>
                </div>
                <Switch
                  checked={values.freeItemsEarnStamps}
                  disabled={!values.enabled}
                  onCheckedChange={(checked) => setValue("freeItemsEarnStamps", checked, { shouldDirty: true })}
                  aria-label="Free items earn stamps"
                />
              </div>
              <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">Require OTP on redeem</p>
                  <p className="text-xs text-muted-foreground">Off by default — customer confirms with an OTP.</p>
                </div>
                <Switch
                  checked={values.requireOtpOnRedeem}
                  disabled={!values.enabled}
                  onCheckedChange={(checked) => setValue("requireOtpOnRedeem", checked, { shouldDirty: true })}
                  aria-label="Require OTP on redeem"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-brand" />
                Live preview
              </CardTitle>
              <CardDescription>How the offer looks to customers right now.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {values.enabled ? (
                <div className="rounded-xl border border-brand/20 bg-brand/5 p-4">
                  <div className="flex items-start gap-3">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-yellow-accent/30 text-brown">
                      <Gift className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-heading text-sm font-semibold text-brand">Loyalty rewards</p>
                      <p className="text-sm text-foreground">
                        Buy {previewTarget} shawarmas, get the {ordinal(previewTarget + 1)} free.
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 rounded-lg bg-background/70 p-3">
                    <p className="text-sm font-semibold">
                      Example: <span className="text-brand">3 of {previewTarget} done</span>
                    </p>
                    <StampCard target={previewTarget} stamps={3} size="sm" className="mt-2" />
                  </div>
                </div>
              ) : (
                <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                  The loyalty program is off — customers will not see an offer.
                </p>
              )}

              <div className="rounded-lg bg-muted/50 p-3 text-sm">
                <p className="font-medium">{summary}</p>
                <p className="mt-1 text-xs text-muted-foreground">{scopeMeta.label}: {scopeMeta.description}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {values.requireOtpOnRedeem ? "OTP is required to redeem." : "No OTP needed to redeem."}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4" />
            Change history
          </CardTitle>
          <CardDescription>Who changed what and when.</CardDescription>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={HISTORY_COLUMNS}
            data={history}
            getRowId={(row) => row.id}
            pageSize={5}
            emptyTitle="No changes yet"
            emptyDescription="Adjustments you save will be listed here."
          />
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        title="Save loyalty settings?"
        description={
          <span>
            The new rules apply from now on. Rewards customers have already earned keep their old expiry, so
            nothing is lost.
          </span>
        }
        confirmLabel="Save changes"
        loading={saving}
        onConfirm={() => void confirmSave()}
      />
    </div>
  );
}

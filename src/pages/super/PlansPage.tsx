import { useCallback, useEffect, useState } from "react";
import { Check, Pencil, RefreshCw } from "lucide-react";
import type { Plan } from "@/types";
import { superService } from "@/services/superService";
import { PageHeader } from "@/components/shared/PageHeader";
import { ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { PlanDialog } from "@/components/super/PlanDialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatINR } from "@/lib/format";
import { errorMessage } from "@/lib/helpers";

type PlanRow = Plan & { businessCount: number };

/** Plans (section 8.4): Free, Basic and Pro with price, outlet limit and features. */
export default function PlansPage() {
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Plan | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPlans(await superService.listPlans());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plans"
        subtitle="Free, Basic and Pro"
        help="What each plan costs, how many outlets it includes and how many businesses are on it."
        actions={
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
        }
      />

      {loading ? (
        <LoadingSkeleton variant="cards" count={3} />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {plans.map((plan) => (
            <Card key={plan.id} className="flex flex-col">
              <CardHeader className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base">{plan.name}</CardTitle>
                  <Badge variant="secondary" className="shrink-0">
                    {plan.businessCount} business{plan.businessCount === 1 ? "" : "es"}
                  </Badge>
                </div>
                <CardDescription>
                  <span className="font-heading text-2xl font-semibold text-foreground">
                    {plan.pricePaiseMonthly === 0 ? "Free" : formatINR(plan.pricePaiseMonthly)}
                  </span>
                  {plan.pricePaiseMonthly === 0 ? null : (
                    <span className="text-muted-foreground"> / month</span>
                  )}
                </CardDescription>
                <p className="text-sm text-muted-foreground">
                  {plan.maxOutlets === null
                    ? "Unlimited outlets"
                    : `Up to ${plan.maxOutlets} outlet${plan.maxOutlets === 1 ? "" : "s"}`}
                </p>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-4">
                <ul className="space-y-2 text-sm">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <Button variant="outline" className="w-full" onClick={() => setEditing(plan)}>
                  <Pencil className="h-4 w-4" />
                  Edit plan
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {editing ? (
        <PlanDialog
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          plan={editing}
          onSaved={() => void load()}
        />
      ) : null}
    </div>
  );
}

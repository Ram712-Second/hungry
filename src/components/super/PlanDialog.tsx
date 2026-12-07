import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import type { Plan } from "@/types";
import { superService } from "@/services/superService";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormField } from "@/components/shared/FormField";
import { ToggleRow } from "@/components/shared/ToggleRow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/helpers";
import { paiseToRupees, rupeesToPaise } from "@/lib/format";

const schema = z.object({
  name: z.string().trim().min(2, "Enter the plan name"),
  priceRupees: z.coerce.number().min(0, "Price cannot be negative"),
  unlimited: z.boolean(),
  maxOutlets: z.coerce.number().int("Use a whole number").min(1, "At least 1 outlet"),
  features: z.string(),
});

type FormValues = z.infer<typeof schema>;

interface PlanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: Plan;
  onSaved: () => void;
}

/** Edit a plan (section 8.4). */
export function PlanDialog({ open, onOpenChange, plan, onSaved }: PlanDialogProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", priceRupees: 0, unlimited: false, maxOutlets: 1, features: "" },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      name: plan.name,
      priceRupees: paiseToRupees(plan.pricePaiseMonthly),
      unlimited: plan.maxOutlets === null,
      maxOutlets: plan.maxOutlets ?? 1,
      features: plan.features.join("\n"),
    });
  }, [open, plan, reset]);

  const unlimited = watch("unlimited");

  const submit = async (values: FormValues) => {
    try {
      const next: Plan = {
        id: plan.id,
        name: values.name,
        pricePaiseMonthly: rupeesToPaise(values.priceRupees),
        maxOutlets: values.unlimited ? null : values.maxOutlets,
        features: values.features
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
      };
      await superService.savePlan(next);
      toast.success(`${next.name} plan updated`);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit {plan.name} plan</DialogTitle>
          <DialogDescription>Change the price, outlet limit and what the plan includes.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(submit)} className="space-y-4">
          <FormField label="Plan name" htmlFor="plan-name" required error={errors.name?.message}>
            <Input id="plan-name" autoComplete="off" {...register("name")} />
          </FormField>

          <FormField
            label="Monthly price (₹)"
            htmlFor="plan-price"
            required
            error={errors.priceRupees?.message}
            hint="Enter 0 to make the plan free."
          >
            <Input
              id="plan-price"
              type="number"
              min={0}
              step="1"
              inputMode="numeric"
              {...register("priceRupees")}
            />
          </FormField>

          <ToggleRow
            label="Unlimited outlets"
            description="Turn off to set a maximum number of outlets."
            checked={unlimited}
            onCheckedChange={(value) => setValue("unlimited", value)}
          />

          {!unlimited ? (
            <FormField label="Outlet limit" htmlFor="plan-outlets" required error={errors.maxOutlets?.message}>
              <Input
                id="plan-outlets"
                type="number"
                min={1}
                step="1"
                inputMode="numeric"
                {...register("maxOutlets")}
              />
            </FormField>
          ) : null}

          <FormField label="Features" htmlFor="plan-features" hint="One feature per line.">
            <Textarea id="plan-features" rows={4} {...register("features")} />
          </FormField>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

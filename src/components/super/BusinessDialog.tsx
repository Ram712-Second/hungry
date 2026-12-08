import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import type { Business, BusinessStatus, Plan } from "@/types";
import { superService, type BusinessRow } from "@/services/superService";
import { menuImage } from "@/mock/images";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/shared/FormField";
import { ImageUpload } from "@/components/shared/ImageUpload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { errorMessage, randomId } from "@/lib/helpers";

const schema = z.object({
  name: z.string().trim().min(2, "Enter the business name"),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and dashes"),
  ownerEmail: z.string().trim().email("Enter a valid owner email").or(z.literal("")),
  ownerName: z.string().trim().optional(),
  outletName: z.string().trim().optional(),
  brandColor: z.string(),
  planId: z.string().min(1, "Pick a plan"),
  status: z.enum(["pending", "active", "suspended"]),
});

type FormValues = z.infer<typeof schema>;

interface BusinessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  business: BusinessRow | null;
  plans: Plan[];
  onSaved: () => void;
}

/** Add / edit a business (section 8.2). */
export function BusinessDialog({ open, onOpenChange, business, plans, onSaved }: BusinessDialogProps) {
  const [logoUrl, setLogoUrl] = useState("");

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "",
      slug: "",
      ownerEmail: "",
      ownerName: "",
      outletName: "",
      brandColor: "#F26B1D",
      planId: plans[0]?.id ?? "plan_free",
      status: "pending",
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      name: business?.name ?? "",
      slug: business?.slug ?? "",
      ownerEmail: business?.ownerEmail ?? "",
      ownerName: business?.ownerName ?? "",
      outletName: business?.outletName ?? "",
      brandColor: business?.brandColor ?? "#F26B1D",
      planId: business?.planId ?? plans[0]?.id ?? "plan_free",
      status: business?.status ?? "pending",
    });
    setLogoUrl(business?.logoUrl ?? "");
  }, [open, business, plans, reset]);

  const submit = async (values: FormValues) => {
    try {
      if (!business && !values.ownerEmail) {
        toast.error("Enter the owner's email so they can sign in.");
        return;
      }
      const payload: Business = {
        id: business?.id ?? `b_${randomId()}`,
        name: values.name,
        slug: values.slug,
        brandColor: values.brandColor,
        logoUrl:
          logoUrl ||
          business?.logoUrl ||
          menuImage(`flat vector round badge logo for ${values.name}, minimal sticker`, "square"),
        status: values.status,
        planId: values.planId,
        highlight: business?.highlight ?? "",
        createdAt: business?.createdAt ?? new Date().toISOString(),
        featureFlags: business?.featureFlags ?? { loyalty: true, customBranding: true, reports: true },
        ownerEmail: values.ownerEmail || business?.ownerEmail,
        ownerName: values.ownerName || business?.ownerName,
        outletName: values.outletName || business?.outletName,
      };
      await superService.saveBusiness(payload);
      toast.success(business ? "Business updated" : "Business added");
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
          <DialogTitle>{business ? "Edit business" : "Add business"}</DialogTitle>
          <DialogDescription>
            {business ? "Update the name, plan or status." : "Create a new tenant on the platform."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(submit)} className="space-y-4">
          <FormField label="Business name" htmlFor="biz-name" required error={errors.name?.message}>
            <Input id="biz-name" autoComplete="off" {...register("name")} />
          </FormField>

          <FormField label="Slug" htmlFor="biz-slug" required error={errors.slug?.message} hint="Lowercase letters, numbers and dashes.">
            <Input id="biz-slug" className="font-mono" autoComplete="off" {...register("slug")} />
          </FormField>

          {!business ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                label="Owner email"
                htmlFor="biz-owner-email"
                required
                error={errors.ownerEmail?.message}
                hint="They receive a sign-in invite."
              >
                <Input id="biz-owner-email" type="email" autoComplete="off" {...register("ownerEmail")} />
              </FormField>
              <FormField label="Owner name" htmlFor="biz-owner-name" error={errors.ownerName?.message}>
                <Input id="biz-owner-name" autoComplete="off" {...register("ownerName")} />
              </FormField>
              <FormField
                label="First outlet name"
                htmlFor="biz-outlet"
                hint="Defaults to “<business> Truck”."
                error={errors.outletName?.message}
              >
                <Input id="biz-outlet" autoComplete="off" {...register("outletName")} />
              </FormField>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Plan" htmlFor="biz-plan" required error={errors.planId?.message}>
              <Select value={watch("planId")} onValueChange={(value) => setValue("planId", value)}>
                <SelectTrigger id="biz-plan">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id}>
                      {plan.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="Status" htmlFor="biz-status" required>
              <Select value={watch("status")} onValueChange={(value) => setValue("status", value as BusinessStatus)}>
                <SelectTrigger id="biz-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
          </div>

          <FormField label="Brand colour" htmlFor="biz-color">
            <div className="flex items-center gap-3">
              <input
                id="biz-color"
                type="color"
                value={watch("brandColor")}
                onChange={(event) => setValue("brandColor", event.target.value)}
                className="h-10 w-14 cursor-pointer rounded-md border bg-background p-1"
                aria-label="Brand colour"
              />
              <Input
                value={watch("brandColor")}
                onChange={(event) => setValue("brandColor", event.target.value)}
                className="w-32 font-mono uppercase"
                aria-label="Brand colour hex"
              />
            </div>
          </FormField>

          <FormField label="Logo" hint="Square images work best.">
            <ImageUpload value={logoUrl} onChange={setLogoUrl} />
          </FormField>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {business ? "Save changes" : "Add business"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

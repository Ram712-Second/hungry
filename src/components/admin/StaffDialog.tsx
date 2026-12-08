import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import type { StaffUser } from "@/types";
import { businessService } from "@/services/businessService";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/shared/FormField";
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
  name: z.string().trim().min(2, "Enter the full name"),
  email: z.string().trim().email("Enter a valid email"),
  role: z.enum(["staff", "owner"]),
});

type FormValues = z.infer<typeof schema>;

interface StaffDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: StaffUser | null;
  businessId: string;
  onSaved: () => void;
}

/** Add / edit a staff member (section 7.9). */
export function StaffDialog({ open, onOpenChange, staff, businessId, onSaved }: StaffDialogProps) {
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", role: "staff" },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      name: staff?.name ?? "",
      email: staff?.email ?? "",
      role: staff?.role === "owner" ? "owner" : "staff",
    });
  }, [open, staff, reset]);

  const submit = async (values: FormValues) => {
    try {
      const payload: StaffUser = {
        id: staff?.id ?? `s_${randomId()}`,
        name: values.name,
        email: values.email.toLowerCase(),
        role: values.role,
        active: staff?.active ?? true,
        businessId,
      };
      await businessService.saveStaff(payload);
      toast.success(staff ? "Staff member updated" : "Staff member added");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{staff ? "Edit staff member" : "Add staff member"}</DialogTitle>
          <DialogDescription>
            {staff
              ? "Update the name or role for this team member."
              : "They receive an email invite and sign in to use the kitchen screen."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(submit)} className="space-y-4">
          <FormField label="Full name" htmlFor="staff-name" required error={errors.name?.message}>
            <Input id="staff-name" autoComplete="off" {...register("name")} />
          </FormField>
          <FormField label="Email" htmlFor="staff-email" required error={errors.email?.message}>
            <Input id="staff-email" type="email" autoComplete="off" {...register("email")} />
          </FormField>
          <FormField label="Role" htmlFor="staff-role" hint="Owners see every admin page; staff see the kitchen screen.">
            <Select
              value={watch("role")}
              onValueChange={(value) => setValue("role", value as FormValues["role"])}
              disabled={staff?.role === "owner" || !staff}
            >
              <SelectTrigger id="staff-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="staff">Staff (kitchen)</SelectItem>
                {staff?.role === "owner" ? <SelectItem value="owner">Owner (admin)</SelectItem> : null}
              </SelectContent>
            </Select>
            {!staff ? (
              <p className="text-xs text-muted-foreground">
                New team members are always kitchen staff. Owners are invited from the superadmin panel.
              </p>
            ) : null}
          </FormField>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {staff ? "Save changes" : "Add staff"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

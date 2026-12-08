import { useEffect, useMemo } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { Category, MenuItem } from "@/types";
import { menuService } from "@/services/menuService";
import { menuImage } from "@/mock/images";
import { FormField } from "@/components/shared/FormField";
import { ImageUpload } from "@/components/shared/ImageUpload";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { errorMessage } from "@/lib/helpers";

const schema = z.object({
  name: z.string().trim().min(2, "Enter an item name."),
  description: z.string().trim().max(240, "Keep the description under 240 characters.").optional(),
  categoryId: z.string().min(1, "Pick a category."),
  price: z.coerce
    .number({ invalid_type_error: "Enter a price in rupees." })
    .positive("Price must be greater than 0.")
    .max(100000, "That price looks too high."),
  imageUrl: z.string().optional(),
  isVeg: z.boolean(),
  countsForLoyalty: z.boolean(),
  rewardEligible: z.boolean(),
  isActive: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

interface MenuItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Item being edited, or null when adding a new one. */
  item: MenuItem | null;
  categories: Category[];
  businessId: string;
  onSaved: () => void;
}

/** Add / edit menu item form (section 7.5). */
export function MenuItemDialog({
  open,
  onOpenChange,
  item,
  categories,
  businessId,
  onSaved,
}: MenuItemDialogProps) {
  const defaultValues = useMemo<Partial<FormValues>>(
    () => ({
      name: item?.name ?? "",
      description: item?.description ?? "",
      categoryId: item?.categoryId ?? categories[0]?.id ?? "",
      price: item ? item.pricePaise / 100 : undefined,
      imageUrl: item?.imageUrl ?? "",
      isVeg: item?.isVeg ?? true,
      countsForLoyalty: item?.countsForLoyalty ?? false,
      rewardEligible: item?.rewardEligible ?? item?.countsForLoyalty ?? false,
      isActive: item?.isActive ?? true,
    }),
    [item, categories],
  );

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues,
  });

  useEffect(() => {
    if (open) reset(defaultValues);
  }, [open, defaultValues, reset]);

  const onSubmit = async (values: FormValues) => {
    try {
      const payload: MenuItem = {
        id: item?.id ?? `i_${Math.random().toString(36).slice(2, 8)}`,
        businessId,
        categoryId: values.categoryId,
        name: values.name.trim(),
        description: values.description?.trim() ?? "",
        pricePaise: Math.round(values.price * 100),
        imageUrl:
          values.imageUrl ||
          menuImage("indian street food dish on a food truck counter, food photography", "square"),
        isVeg: values.isVeg,
        countsForLoyalty: values.countsForLoyalty,
        rewardEligible: values.rewardEligible,
        isActive: values.isActive,
        soldLast7Days: item?.soldLast7Days,
        salesLast7DaysPaise: item?.salesLast7DaysPaise,
      };
      await menuService.saveItem(payload);
      toast.success(item ? "Item updated" : "Item added");
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? "Edit item" : "Add item"}</DialogTitle>
          <DialogDescription>
            Set the details customers will see on the menu.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FormField label="Name" htmlFor="item-name" required error={errors.name?.message}>
            <Input id="item-name" placeholder="Chicken Shawarma" {...register("name")} />
          </FormField>

          <FormField label="Description" htmlFor="item-description" error={errors.description?.message}>
            <Textarea
              id="item-description"
              placeholder="A short, tasty description."
              rows={3}
              {...register("description")}
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Category" required error={errors.categoryId?.message}>
              <Controller
                name="categoryId"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger aria-label="Category">
                      <SelectValue placeholder="Pick a category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </FormField>

            <FormField label="Price (₹)" htmlFor="item-price" required error={errors.price?.message}>
              <Input
                id="item-price"
                type="number"
                inputMode="decimal"
                min={1}
                step={1}
                placeholder="120"
                {...register("price")}
              />
            </FormField>
          </div>

          <FormField label="Photo" error={errors.imageUrl?.message}>
            <Controller
              name="imageUrl"
              control={control}
              render={({ field }) => (
                <ImageUpload
                  value={field.value}
                  onChange={field.onChange}
                  businessId={businessId}
                  folder="items"
                  fileName={/^[0-9a-f-]{36}$/i.test(item?.id ?? "") ? item?.id : undefined}
                />
              )}
            />
          </FormField>

          <div className="space-y-3 rounded-lg border p-3">
            <label className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">Vegetarian</span>
              <Controller
                name="isVeg"
                control={control}
                render={({ field }) => (
                  <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Vegetarian" />
                )}
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">Counts for loyalty</span>
              <Controller
                name="countsForLoyalty"
                control={control}
                render={({ field }) => (
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    aria-label="Counts for loyalty"
                  />
                )}
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">Can be the free reward</span>
              <Controller
                name="rewardEligible"
                control={control}
                render={({ field }) => (
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    aria-label="Can be the free reward"
                  />
                )}
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm">
              <span className="font-medium">Active (visible on the menu)</span>
              <Controller
                name="isActive"
                control={control}
                render={({ field }) => (
                  <Switch checked={field.value} onCheckedChange={field.onChange} aria-label="Active" />
                )}
              />
            </label>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {item ? "Save changes" : "Add item"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

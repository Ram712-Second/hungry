import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Gift, ImageOff, Pencil, Plus, RefreshCw } from "lucide-react";
import type { Category, MenuItem } from "@/types";
import { menuService } from "@/services/menuService";
import { activeBusinessId } from "@/services/context";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { MenuItemDialog } from "@/components/admin/MenuItemDialog";
import { CategoryManager } from "@/components/admin/CategoryManager";
import { formatINR } from "@/lib/format";
import { errorMessage } from "@/lib/helpers";

/** Menu items page (section 7.5): items table, add / edit form and category manager. */
export default function MenuItemsPage() {
  const businessId = activeBusinessId();

  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [itemRows, categoryRows] = await Promise.all([
        menuService.getItems(businessId),
        menuService.getCategories(businessId),
      ]);
      setItems(itemRows);
      setCategories(categoryRows);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  const categoryName = useMemo(() => {
    const map = new Map(categories.map((category) => [category.id, category.name]));
    return (id: string) => map.get(id) ?? "Uncategorised";
  }, [categories]);

  const openAdd = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (item: MenuItem) => {
    setEditing(item);
    setDialogOpen(true);
  };

  const toggleActive = async (item: MenuItem, value: boolean) => {
    setBusyId(item.id);
    try {
      const updated = await menuService.toggleItemActive(item.id, value);
      setItems((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      toast.success(value ? `${updated.name} is now live` : `${updated.name} hidden`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const columns: DataTableColumn<MenuItem>[] = [
    {
      key: "photo",
      header: "",
      cell: (item) => (
        <div className="h-10 w-10 overflow-hidden rounded-md bg-muted">
          {item.imageUrl ? (
            <img src={item.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <span className="grid h-full w-full place-items-center text-muted-foreground">
              <ImageOff className="h-4 w-4" />
            </span>
          )}
        </div>
      ),
      className: "w-14",
    },
    {
      key: "name",
      header: "Item",
      cell: (item) => (
        <div className="min-w-0">
          <p className="truncate font-medium">
            {item.name}
            {item.isVeg ? (
              <span className="ml-2 align-middle text-xs text-status-ready">Veg</span>
            ) : (
              <span className="ml-2 align-middle text-xs text-status-cancelled">Non-veg</span>
            )}
          </p>
          <p className="line-clamp-1 text-xs text-muted-foreground">{item.description}</p>
        </div>
      ),
      sortValue: (item) => item.name.toLowerCase(),
    },
    {
      key: "category",
      header: "Category",
      cell: (item) => <span className="text-muted-foreground">{categoryName(item.categoryId)}</span>,
      className: "hidden sm:table-cell",
      sortValue: (item) => categoryName(item.categoryId).toLowerCase(),
    },
    {
      key: "price",
      header: "Price",
      align: "right",
      cell: (item) => <span className="tabular-nums">{formatINR(item.pricePaise)}</span>,
      sortValue: (item) => item.pricePaise,
    },
    {
      key: "loyalty",
      header: "Loyalty",
      align: "center",
      cell: (item) =>
        item.countsForLoyalty ? (
          <Badge className="gap-1 bg-brand/10 text-brand hover:bg-brand/10">
            <Gift className="h-3 w-3" />
            Counts
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
      className: "hidden md:table-cell",
    },
    {
      key: "sold",
      header: "Sold (7 days)",
      align: "right",
      cell: (item) => (
        <span className="text-sm text-muted-foreground">
          <span className="font-medium tabular-nums text-foreground">
            {item.soldLast7Days ?? 0}
          </span>{" "}
          · {formatINR(item.salesLast7DaysPaise ?? 0)}
        </span>
      ),
      sortValue: (item) => item.soldLast7Days ?? 0,
      className: "hidden lg:table-cell",
    },
    {
      key: "active",
      header: "Active",
      align: "center",
      cell: (item) => (
        <Switch
          checked={item.isActive}
          disabled={busyId === item.id}
          onCheckedChange={(value) => void toggleActive(item, value)}
          aria-label={`${item.isActive ? "Hide" : "Show"} ${item.name}`}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu items"
        subtitle="Your dishes, prices and photos"
        help="Add items, set prices and control what customers can order. Categories drive the menu tabs."
        actions={
          <>
            <Button variant="outline" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" />
              Add item
            </Button>
          </>
        }
      />

      <DataTable
        columns={columns}
        data={items}
        getRowId={(item) => item.id}
        loading={loading}
        error={error}
        onRetry={() => void load()}
        searchable
        searchPlaceholder="Search items"
        emptyTitle="No menu items yet"
        emptyDescription="Add your first dish to start selling."
        emptyAction={
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" />
            Add item
          </Button>
        }
        rowActions={(item) => (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => openEdit(item)}
            aria-label={`Edit ${item.name}`}
          >
            <Pencil className="h-4 w-4" />
          </Button>
        )}
      />

      <CategoryManager categories={categories} businessId={businessId} onChanged={() => void load()} />

      <MenuItemDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        item={editing}
        categories={categories}
        businessId={businessId}
        onSaved={() => void load()}
      />
    </div>
  );
}

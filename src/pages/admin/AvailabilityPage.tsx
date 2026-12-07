import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCheck, ClipboardCopy, Eraser, Save, UtensilsCrossed } from "lucide-react";
import type { Category, DailyAvailability, MenuItem } from "@/types";
import { menuService } from "@/services/menuService";
import { reportService } from "@/services/reportService";
import { activeBusinessId, activeOutletId } from "@/services/context";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { formatINR } from "@/lib/format";
import { addDays, errorMessage, formatDate, todayISO } from "@/lib/helpers";
import { cn } from "@/lib/utils";

interface RowState {
  isAvailable: boolean;
  isSoldOut: boolean;
}

type RowMap = Record<string, RowState>;

interface ItemSales {
  units: number;
  salesPaise: number;
}

/** Today's availability page (section 7.6): what is on the menu and what has sold out. */
export default function AvailabilityPage() {
  const businessId = activeBusinessId();
  const outletId = useMemo(() => activeOutletId(), []);
  const date = todayISO();
  const yesterday = todayISO(addDays(new Date(), -1));

  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [rows, setRows] = useState<RowMap>({});
  const [sales, setSales] = useState<Map<string, ItemSales>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copying, setCopying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [itemRows, categoryRows, availabilityRows, salesMap] = await Promise.all([
        menuService.getItems(businessId),
        menuService.getCategories(businessId),
        menuService.getAvailability(outletId, date),
        reportService.getItemSales(date, businessId),
      ]);
      const active = itemRows.filter((item) => item.isActive);
      setItems(active);
      setCategories(categoryRows);
      setSales(salesMap);
      const next: RowMap = {};
      active.forEach((item) => {
        const row = availabilityRows.find((entry) => entry.itemId === item.id);
        next[item.id] = {
          isAvailable: row ? row.isAvailable : true,
          isSoldOut: row ? row.isSoldOut : false,
        };
      });
      setRows(next);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [businessId, outletId, date]);

  useEffect(() => {
    void load();
  }, [load]);

  const setAvailability = (itemId: string, value: boolean) => {
    setRows((prev) => ({
      ...prev,
      [itemId]: { isAvailable: value, isSoldOut: value ? prev[itemId]?.isSoldOut ?? false : false },
    }));
  };

  const setSoldOut = (itemId: string, value: boolean) => {
    setRows((prev) => ({ ...prev, [itemId]: { ...prev[itemId], isSoldOut: value } }));
  };

  const selectAll = () => {
    setRows((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([id]) => [id, { isAvailable: true, isSoldOut: false }]),
      ),
    );
    toast.success("All items marked available");
  };

  const clearAll = () => {
    setRows((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([id]) => [id, { isAvailable: false, isSoldOut: false }]),
      ),
    );
    toast.success("All items cleared");
  };

  const copyYesterday = async () => {
    setCopying(true);
    try {
      const previous = await menuService.getAvailability(outletId, yesterday);
      setRows(() => {
        const next: RowMap = {};
        items.forEach((item) => {
          const row = previous.find((entry) => entry.itemId === item.id);
          next[item.id] = {
            isAvailable: row ? row.isAvailable : true,
            isSoldOut: row ? row.isSoldOut : false,
          };
        });
        return next;
      });
      toast.success("Copied yesterday's menu");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCopying(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload: DailyAvailability[] = items.map((item) => ({
        outletId,
        itemId: item.id,
        date,
        isAvailable: rows[item.id]?.isAvailable ?? true,
        isSoldOut: rows[item.id]?.isSoldOut ?? false,
        unitsSoldToday: sales.get(item.id)?.units ?? 0,
        salesTodayPaise: sales.get(item.id)?.salesPaise ?? 0,
      }));
      await menuService.saveAvailability(payload);
      toast.success("Today's menu saved");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const grouped = useMemo(() => {
    const known = new Set(categories.map((category) => category.id));
    const groups = categories
      .map((category) => ({
        id: category.id,
        name: category.name,
        items: items.filter((item) => item.categoryId === category.id),
      }))
      .filter((group) => group.items.length > 0);
    const orphans = items.filter((item) => !known.has(item.categoryId));
    if (orphans.length) groups.push({ id: "__other", name: "Other", items: orphans });
    return groups;
  }, [categories, items]);

  const availableCount = items.filter((item) => rows[item.id]?.isAvailable).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Today's availability"
        subtitle={formatDate(date)}
        help="Switch items on for today, mark anything that has sold out, then save."
        actions={
          <Button onClick={() => void save()} disabled={saving || loading || !items.length}>
            <Save className="h-4 w-4" />
            Save today's menu
          </Button>
        }
      />

      {loading ? (
        <LoadingSkeleton variant="list" count={6} />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<UtensilsCrossed className="h-6 w-6" />}
          title="No active items"
          description="Add or activate items on the Menu items page to set today's availability."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <Card>
              <CardContent className="flex flex-wrap items-center gap-2 p-3">
                <span className="mr-auto text-sm text-muted-foreground">
                  <span className="font-semibold text-foreground">{availableCount}</span> of{" "}
                  {items.length} items available today
                </span>
                <Button variant="outline" size="sm" disabled={copying} onClick={() => void copyYesterday()}>
                  <ClipboardCopy className="h-4 w-4" />
                  Copy yesterday's menu
                </Button>
                <Button variant="outline" size="sm" onClick={selectAll}>
                  <CheckCheck className="h-4 w-4" />
                  Select all
                </Button>
                <Button variant="outline" size="sm" onClick={clearAll}>
                  <Eraser className="h-4 w-4" />
                  Clear all
                </Button>
              </CardContent>
            </Card>

            {grouped.map((group) => (
              <Card key={group.id}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    {group.name}
                  </CardTitle>
                </CardHeader>
                <CardContent className="divide-y p-0">
                  {group.items.map((item) => {
                    const row = rows[item.id] ?? { isAvailable: true, isSoldOut: false };
                    const itemSales = sales.get(item.id);
                    return (
                      <div key={item.id} className="flex flex-wrap items-center gap-3 px-3 py-3">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md bg-muted">
                          <img
                            src={item.imageUrl}
                            alt=""
                            loading="lazy"
                            className={cn(
                              "h-full w-full object-cover",
                              !row.isAvailable && "opacity-50",
                            )}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{item.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatINR(item.pricePaise)} ·{" "}
                            {itemSales?.units ?? 0} sold today ·{" "}
                            {formatINR(itemSales?.salesPaise ?? 0)}
                          </p>
                        </div>
                        <label className="flex items-center gap-2 text-xs font-medium">
                          <Switch
                            checked={row.isAvailable}
                            onCheckedChange={(value) => setAvailability(item.id, value)}
                            aria-label={`Available today: ${item.name}`}
                          />
                          Available
                        </label>
                        <label className="flex items-center gap-2 text-xs font-medium">
                          <Switch
                            checked={row.isSoldOut}
                            disabled={!row.isAvailable}
                            onCheckedChange={(value) => setSoldOut(item.id, value)}
                            aria-label={`Sold out: ${item.name}`}
                          />
                          Sold out
                        </label>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="lg:col-span-1">
            <Card className="lg:sticky lg:top-20">
              <CardHeader>
                <CardTitle className="text-base">Customer menu preview</CardTitle>
                <CardDescription>
                  How the menu looks to customers right now. Items you switch off are hidden.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {grouped.map((group) => {
                  const availableItems = group.items.filter((item) => rows[item.id]?.isAvailable);
                  if (!availableItems.length) return null;
                  return (
                    <div key={group.id} className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {group.name}
                      </p>
                      <ul className="space-y-1.5">
                        {availableItems.map((item) => {
                          const soldOut = rows[item.id]?.isSoldOut;
                          return (
                            <li
                              key={item.id}
                              className={cn(
                                "flex items-center justify-between gap-2 text-sm",
                                soldOut && "text-muted-foreground",
                              )}
                            >
                              <span className="min-w-0 flex-1 truncate">
                                {item.name}
                                {soldOut ? (
                                  <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">
                                    Sold out
                                  </span>
                                ) : null}
                              </span>
                              <span className="tabular-nums text-muted-foreground">
                                {formatINR(item.pricePaise)}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
                {availableCount === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No items are available — customers will see an empty menu.
                  </p>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

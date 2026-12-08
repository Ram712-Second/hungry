import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ShoppingBag, UtensilsCrossed } from "lucide-react";
import type { CustomerMenu } from "@/services/menuService";
import { menuService } from "@/services/menuService";
import { useCart } from "@/context/CartContext";
import { DEFAULT_OUTLET_SLUG } from "@/services/context";
import { CustomerShell } from "@/components/shared/CustomerShell";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { MenuItemCard } from "@/components/customer/MenuItemCard";
import { CartSheet } from "@/components/customer/CartSheet";
import { LoyaltyBanner } from "@/components/customer/LoyaltyBanner";
import { formatINR } from "@/lib/format";
import { errorMessage } from "@/lib/helpers";
import { cn } from "@/lib/utils";

/**
 * Scan-to-order QR menu (section 6.1). Shows today's available items for the
 * outlet, a loyalty banner, sticky category tabs and a floating cart bar.
 */
export default function MenuPage() {
  const { outletSlug = DEFAULT_OUTLET_SLUG } = useParams();
  const navigate = useNavigate();
  const {
    hydrate,
    lines,
    totalItems,
    subtotalPaise,
    phone,
    addItem,
    setQuantity,
  } = useCart();

  const [menu, setMenu] = useState<CustomerMenu | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("");
  const [cartOpen, setCartOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await menuService.getMenu(outletSlug);
      setMenu(data);
      setActiveCategory((prev) => {
        if (prev && data.categories.some((c) => c.id === prev)) return prev;
        const first = data.categories.find((c) => data.items.some((i) => i.categoryId === c.id));
        return first?.id ?? data.categories[0]?.id ?? "";
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [outletSlug]);

  useEffect(() => {
    hydrate(outletSlug);
  }, [hydrate, outletSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  const quantityByItem = useMemo(
    () => Object.fromEntries(lines.map((line) => [line.itemId, line.quantity])),
    [lines],
  );

  const categories = useMemo(
    () => (menu ? menu.categories.filter((c) => menu.items.some((i) => i.categoryId === c.id)) : []),
    [menu],
  );

  const activeId = categories.some((c) => c.id === activeCategory)
    ? activeCategory
    : categories[0]?.id ?? "";
  const activeName = categories.find((c) => c.id === activeId)?.name ?? "Menu";
  const visibleItems = useMemo(
    () => (menu ? menu.items.filter((item) => item.categoryId === activeId) : []),
    [menu, activeId],
  );

  const banner =
    menu && categories.length ? (
      <>
        {!menu.acceptingOrders ? (
          <div className="flex items-center gap-2 border-t border-status-cancelled/20 bg-status-cancelled/10 px-4 py-2 text-sm text-status-cancelled">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Closed right now{menu.closedReason ? ` — ${menu.closedReason}` : ""}</span>
          </div>
        ) : null}
        <nav aria-label="Menu categories" className="border-t bg-background/95">
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-2">
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                onClick={() => setActiveCategory(category.id)}
                aria-pressed={category.id === activeId}
                className={cn(
                  "whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                  category.id === activeId
                    ? "border-brand bg-brand text-brand-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {category.name}
              </button>
            ))}
          </div>
        </nav>
      </>
    ) : null;

  return (
    <CustomerShell
      businessName={menu?.business.name ?? "Roll & Load"}
      logoUrl={menu?.business.logoUrl}
      outletName={menu?.outlet.name}
      cartCount={totalItems}
      onCartClick={() => setCartOpen(true)}
      rewardsHref={`/m/${outletSlug}/rewards`}
      banner={banner}
    >
      <div className="space-y-4 px-4 py-4">
        {loading ? (
          <LoadingSkeleton variant="cards" count={4} />
        ) : error ? (
          <ErrorState description={error} onRetry={() => void load()} />
        ) : !menu ? null : menu.items.length === 0 ? (
          <EmptyState
            icon={<UtensilsCrossed className="h-6 w-6" />}
            title="Menu not set for today"
            description="This outlet hasn't published a menu yet. Please check back a little later."
            action={
              <button
                type="button"
                onClick={() => void load()}
                className="text-sm font-medium text-brand underline-offset-4 hover:underline"
              >
                Refresh
              </button>
            }
          />
        ) : (
          <>
            <LoyaltyBanner settings={menu.loyalty} defaultPhone={phone} outletSlug={outletSlug} />

            <section className="space-y-3">
              <h2 className="font-heading text-lg font-semibold">{activeName}</h2>
              {visibleItems.map((item) => (
                <MenuItemCard
                  key={item.id}
                  item={item}
                  quantity={quantityByItem[item.id] ?? 0}
                  onAdd={() => addItem(item, outletSlug)}
                  onQuantityChange={(next) => setQuantity(item.id, next)}
                />
              ))}
            </section>
          </>
        )}
      </div>

      {menu && totalItems > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[480px] p-3">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="safe-bottom pointer-events-auto flex w-full items-center gap-3 rounded-xl bg-brand px-4 py-3 text-left text-brand-foreground shadow-lg transition-transform active:scale-[0.99]"
          >
            <span className="relative grid h-10 w-10 place-items-center rounded-full bg-brand-foreground/15">
              <ShoppingBag className="h-5 w-5" />
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-yellow-accent px-1 text-[11px] font-semibold text-brown">
                {totalItems}
              </span>
            </span>
            <span className="flex-1">
              <span className="block text-sm font-semibold">View cart</span>
              <span className="block text-xs opacity-90">
                {totalItems} {totalItems === 1 ? "item" : "items"}
              </span>
            </span>
            <span className="font-heading text-base font-bold tabular-nums">
              {formatINR(subtotalPaise)}
            </span>
          </button>
        </div>
      ) : null}

      <CartSheet
        open={cartOpen}
        onOpenChange={setCartOpen}
        onContinue={() => navigate(`/m/${outletSlug}/checkout`)}
      />
    </CustomerShell>
  );
}

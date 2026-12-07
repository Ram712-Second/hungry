import { Plus, Gift } from "lucide-react";
import type { CustomerMenuItem } from "@/services/menuService";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PriceText } from "@/components/shared/PriceText";
import { QuantityStepper } from "./QuantityStepper";
import { cn } from "@/lib/utils";

interface MenuItemCardProps {
  item: CustomerMenuItem;
  quantity: number;
  onAdd: () => void;
  onQuantityChange: (quantity: number) => void;
}

/** Small square veg / non-veg mark (green / red) used on Indian menus. */
function VegMark({ isVeg }: { isVeg: boolean }) {
  return (
    <span
      className={cn(
        "grid h-4 w-4 shrink-0 place-items-center rounded-sm border",
        isVeg ? "border-status-ready" : "border-status-cancelled",
      )}
      aria-label={isVeg ? "Veg" : "Non-veg"}
    >
      <span
        className={cn("h-2 w-2 rounded-full", isVeg ? "bg-status-ready" : "bg-status-cancelled")}
      />
    </span>
  );
}

/** Photo, name, description, price and an add button or quantity stepper. */
export function MenuItemCard({ item, quantity, onAdd, onQuantityChange }: MenuItemCardProps) {
  const soldOut = item.isSoldOut;

  return (
    <article
      className={cn(
        "flex gap-3 rounded-xl border bg-card p-3 shadow-sm",
        soldOut && "opacity-60",
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <VegMark isVeg={item.isVeg} />
          {item.isBestSeller && !soldOut ? (
            <Badge className="bg-yellow-accent text-brown hover:bg-yellow-accent">
              Best seller today
            </Badge>
          ) : null}
          {soldOut ? (
            <Badge variant="secondary" className="text-muted-foreground">
              Sold out
            </Badge>
          ) : null}
        </div>

        <h3 className="mt-1 font-heading text-base font-semibold leading-tight">{item.name}</h3>
        <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{item.description}</p>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <PriceText paise={item.pricePaise} className="text-base" />
          {item.countsForLoyalty ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-brand">
              <Gift className="h-3.5 w-3.5" />
              Counts for loyalty
            </span>
          ) : null}
        </div>

        <div className="mt-3">
          {soldOut ? (
            <Button variant="outline" size="sm" disabled className="h-11">
              Sold out
            </Button>
          ) : quantity > 0 ? (
            <QuantityStepper value={quantity} onChange={onQuantityChange} />
          ) : (
            <Button size="sm" onClick={onAdd} className="h-11 px-6">
              <Plus className="h-4 w-4" />
              Add
            </Button>
          )}
        </div>
      </div>

      <div className="h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-muted sm:h-28 sm:w-28">
        <img
          src={item.imageUrl}
          alt={item.name}
          loading="lazy"
          className={cn("h-full w-full object-cover", soldOut && "grayscale")}
        />
      </div>
    </article>
  );
}

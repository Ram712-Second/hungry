import { Trash2, ShoppingBag } from "lucide-react";
import { useCart } from "@/context/CartContext";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { PriceText } from "@/components/shared/PriceText";
import { QuantityStepper } from "./QuantityStepper";
import { formatINR } from "@/lib/format";

interface CartSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onContinue: () => void;
  pickupNote?: string;
}

/** Bottom sheet with the cart lines, totals and the checkout button. */
export function CartSheet({
  open,
  onOpenChange,
  onContinue,
  pickupNote = "Pickup at the counter",
}: CartSheetProps) {
  const { lines, totalItems, subtotalPaise, setQuantity, removeItem } = useCart();
  const empty = lines.length === 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-w-[480px] rounded-t-2xl p-0"
      >
        <div className="flex max-h-[85vh] flex-col">
          <SheetHeader className="border-b px-5 py-4 text-left">
            <SheetTitle>Your cart</SheetTitle>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            {empty ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <div className="grid h-12 w-12 place-items-center rounded-full bg-muted text-muted-foreground">
                  <ShoppingBag className="h-6 w-6" />
                </div>
                <p className="font-heading font-semibold">Your cart is empty</p>
                <p className="text-sm text-muted-foreground">Add something tasty from the menu.</p>
              </div>
            ) : (
              <ul className="space-y-4">
                {lines.map((line) => (
                  <li key={line.itemId} className="flex items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                      <img src={line.imageUrl} alt="" className="h-full w-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{line.name}</p>
                      <PriceText paise={line.unitPricePaise * line.quantity} className="text-sm" />
                    </div>
                    <QuantityStepper
                      value={line.quantity}
                      onChange={(next) => setQuantity(line.itemId, next)}
                      size="sm"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${line.name}`}
                      onClick={() => removeItem(line.itemId)}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t px-5 py-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>Subtotal ({totalItems} {totalItems === 1 ? "item" : "items"})</span>
                <span className="tabular-nums">{formatINR(subtotalPaise)}</span>
              </div>
              <div className="flex items-center justify-between font-heading text-base font-semibold">
                <span>Total</span>
                <PriceText paise={subtotalPaise} />
              </div>
            </div>

            <p className="mt-2 rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
              {pickupNote}
            </p>

            <Button
              className="mt-3 h-12 w-full text-base"
              disabled={empty}
              onClick={() => {
                onOpenChange(false);
                onContinue();
              }}
            >
              Continue to checkout
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

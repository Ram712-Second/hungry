import { Gift, Phone } from "lucide-react";
import type { Order, OrderStatus } from "@/types";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { OrderTimeline } from "@/components/customer/OrderTimeline";
import { formatINR } from "@/lib/format";
import { formatDate, formatTime, titleCase } from "@/lib/helpers";

/** Statuses where cancelling or refunding still makes sense. */
const ACTIONABLE: OrderStatus[] = ["pending_payment", "paid", "preparing", "ready"];

interface OrderDetailSheetProps {
  order: Order | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCancel: (order: Order) => void;
  onRefund: (order: Order) => void;
  busy?: boolean;
}

/** Side sheet with the full order detail and its live timeline (section 7.4). */
export function OrderDetailSheet({
  order,
  open,
  onOpenChange,
  onCancel,
  onRefund,
  busy,
}: OrderDetailSheetProps) {
  const canCancel = order ? ACTIONABLE.includes(order.status) : false;
  const canRefund = order ? canCancel || order.status === "cancelled" : false;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-md"
      >
        {order ? (
          <>
            <SheetHeader className="border-b p-4 pr-12">
              <div className="flex items-center justify-between gap-2">
                <SheetTitle className="font-heading text-xl">
                  Order #{order.tokenNumber}
                </SheetTitle>
                <StatusBadge kind="order" status={order.status} />
              </div>
              <SheetDescription>
                {formatDate(order.orderDate)} · placed {formatTime(order.createdAt)}
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 space-y-4 p-4">
              <OrderTimeline status={order.status} />

              <Separator />

              <section className="space-y-1 text-sm">
                <h3 className="font-heading text-sm font-semibold">Customer</h3>
                <p>{order.customerName}</p>
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <Phone className="h-3.5 w-3.5" />
                  {order.customerPhone}
                </p>
              </section>

              <Separator />

              <section className="space-y-2">
                <h3 className="font-heading text-sm font-semibold">Items</h3>
                <ul className="space-y-2">
                  {order.items.map((item, index) => (
                    <li
                      key={`${item.itemId}-${index}`}
                      className="flex items-start justify-between gap-2 text-sm"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold">{item.quantity}×</span>{" "}
                        {item.nameSnapshot}
                        {item.isFreeReward ? (
                          <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-yellow-accent/30 px-1.5 py-0.5 text-[11px] font-semibold text-brown align-middle">
                            <Gift className="h-3 w-3" />
                            Free
                          </span>
                        ) : null}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {formatINR(item.unitPricePaise * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <Separator />

              <section className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="tabular-nums">{formatINR(order.subtotalPaise)}</span>
                </div>
                {order.discountPaise > 0 ? (
                  <div className="flex justify-between text-status-ready">
                    <span>Free reward</span>
                    <span className="tabular-nums">−{formatINR(order.discountPaise)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between border-t pt-1.5 font-heading text-base font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">{formatINR(order.totalPaise)}</span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Payment</span>
                  <span>
                    {titleCase(order.paymentMethod)}
                    {order.paidAt ? ` · paid ${formatTime(order.paidAt)}` : " · unpaid"}
                  </span>
                </div>
                {typeof order.stampsEarned === "number" ? (
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Stamps earned</span>
                    <span className="tabular-nums">{order.stampsEarned}</span>
                  </div>
                ) : null}
              </section>
            </div>

            <div className="flex gap-2 border-t p-4">
              <Button
                variant="outline"
                className="flex-1"
                disabled={!canCancel || busy}
                onClick={() => onCancel(order)}
              >
                Cancel order
              </Button>
              <Button
                variant="destructive"
                className="flex-1"
                disabled={!canRefund || busy}
                onClick={() => onRefund(order)}
              >
                Mark refunded
              </Button>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

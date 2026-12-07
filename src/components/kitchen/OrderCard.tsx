import { Clock, Gift } from "lucide-react";
import type { Order, OrderStatus } from "@/types";
import { Button } from "@/components/ui/button";
import { PriceText } from "@/components/shared/PriceText";
import { formatTime, minutesSince, formatWait } from "@/lib/helpers";
import { cn } from "@/lib/utils";

/** One-tap action per status: paid → Start, preparing → Ready, ready → Collected. */
const NEXT: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  paid: { status: "preparing", label: "Start" },
  preparing: { status: "ready", label: "Ready" },
  ready: { status: "collected", label: "Collected" },
};

interface OrderCardProps {
  order: Order;
  /** Ticking clock so the waiting time stays live. */
  now: Date;
  busy?: boolean;
  onAdvance: (order: Order, next: OrderStatus, label: string) => void;
}

/** Kitchen order card (section 7.2): token, items, waiting time and one button. */
export function OrderCard({ order, now, busy, onAdvance }: OrderCardProps) {
  const waitMinutes = minutesSince(order.paidAt ?? order.createdAt, now);
  const late = waitMinutes > 10;
  const next = NEXT[order.status];
  const hasFreeItem = order.items.some((item) => item.isFreeReward);

  return (
    <article
      className={cn(
        "rounded-xl border bg-card p-3 shadow-sm",
        late ? "border-status-cancelled/50" : "border-border",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-heading text-2xl font-bold leading-none tabular-nums">
            #{order.tokenNumber}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{order.customerName}</p>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold",
            late
              ? "bg-status-cancelled/15 text-status-cancelled"
              : "bg-muted text-muted-foreground",
          )}
        >
          <Clock className="h-3.5 w-3.5" />
          {formatWait(waitMinutes)}
        </span>
      </div>

      <ul className="mt-2 space-y-1">
        {order.items.map((item, index) => (
          <li
            key={`${item.itemId}-${index}`}
            className="flex items-center justify-between gap-2 text-sm"
          >
            <span className="min-w-0 flex-1 truncate">
              <span className="font-semibold">{item.quantity}×</span> {item.nameSnapshot}
            </span>
            {item.isFreeReward ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-yellow-accent/30 px-1.5 py-0.5 text-[11px] font-semibold text-brown">
                <Gift className="h-3 w-3" />
                Free
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      <div className="mt-2 flex items-center justify-between border-t pt-2">
        <span className="text-xs text-muted-foreground">
          {order.paidAt ? `Paid ${formatTime(order.paidAt)}` : "Not paid"}
        </span>
        <PriceText paise={order.totalPaise} className="text-sm" />
      </div>

      {hasFreeItem ? (
        <p className="mt-1 text-[11px] text-muted-foreground">Includes a free reward item</p>
      ) : null}

      {next ? (
        <Button
          className="mt-3 h-12 w-full text-base"
          disabled={busy}
          onClick={() => onAdvance(order, next.status, next.label)}
        >
          {next.label}
        </Button>
      ) : null}
    </article>
  );
}

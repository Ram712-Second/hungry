import { Check, XCircle } from "lucide-react";
import type { OrderStatus } from "@/types";
import { cn } from "@/lib/utils";

const STEPS: { status: OrderStatus; label: string; hint: string }[] = [
  { status: "paid", label: "Paid", hint: "Order received" },
  { status: "preparing", label: "Preparing", hint: "We're cooking it fresh" },
  { status: "ready", label: "Ready", hint: "Collect at the counter" },
  { status: "collected", label: "Collected", hint: "Enjoy your meal" },
];

interface OrderTimelineProps {
  status: OrderStatus;
  className?: string;
}

/** Vertical Paid → Preparing → Ready → Collected timeline. */
export function OrderTimeline({ status, className }: OrderTimelineProps) {
  if (status === "pending_payment") {
    return (
      <div
        className={cn(
          "flex items-center gap-3 rounded-lg border border-yellow-accent/50 bg-yellow-accent/15 px-4 py-3 text-sm text-brown",
          className,
        )}
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-brand" />
        <span>Waiting for the payment confirmation. This page updates automatically.</span>
      </div>
    );
  }

  if (status === "cancelled" || status === "refunded") {
    return (
      <div
        className={cn(
          "flex items-center gap-3 rounded-lg border border-status-cancelled/30 bg-status-cancelled/10 px-4 py-3 text-sm",
          className,
        )}
      >
        <XCircle className="h-5 w-5 shrink-0 text-status-cancelled" />
        <span>
          {status === "cancelled"
            ? "This order was cancelled."
            : "This order was refunded."}
        </span>
      </div>
    );
  }

  const currentIndex = STEPS.findIndex((step) => step.status === status);

  return (
    <ol className={cn("space-y-0", className)}>
      {STEPS.map((step, index) => {
        const done = currentIndex >= 0 && index < currentIndex;
        const active = index === currentIndex;
        const last = index === STEPS.length - 1;

        return (
          <li key={step.status} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 text-xs font-semibold transition-colors",
                  done && "border-brand bg-brand text-brand-foreground",
                  active && "border-brand bg-background text-brand",
                  !done && !active && "border-border bg-muted text-muted-foreground",
                )}
              >
                {done ? <Check className="h-4 w-4" /> : index + 1}
              </span>
              {!last ? (
                <span
                  className={cn(
                    "my-1 w-0.5 flex-1",
                    done ? "bg-brand" : "bg-border",
                  )}
                />
              ) : null}
            </div>
            <div className={cn("pb-6", last && "pb-0")}>
              <p
                className={cn(
                  "font-heading text-sm font-semibold",
                  active ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {step.label}
                {active ? (
                  <span className="ml-2 inline-flex h-2 w-2 animate-pulse rounded-full bg-brand align-middle" />
                ) : null}
              </p>
              <p className="text-xs text-muted-foreground">{step.hint}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

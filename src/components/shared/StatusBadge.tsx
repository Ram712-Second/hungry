import type { BusinessStatus, LoyaltyRewardStatus, OrderStatus, SubscriptionStatus } from "@/types";
import { cn } from "@/lib/utils";

type BadgeKind = "order" | "business" | "reward" | "subscription";

interface Meta {
  label: string;
  className: string;
}

const ORDER_STATUS: Record<OrderStatus, Meta> = {
  pending_payment: { label: "Awaiting payment", className: "bg-muted text-muted-foreground border-border" },
  paid: { label: "New", className: "bg-status-new/15 text-status-new border-status-new/30" },
  preparing: { label: "Preparing", className: "bg-status-preparing/20 text-foreground border-status-preparing/40" },
  ready: { label: "Ready", className: "bg-status-ready/15 text-status-ready border-status-ready/30" },
  collected: { label: "Collected", className: "bg-status-collected/15 text-muted-foreground border-status-collected/30" },
  cancelled: { label: "Cancelled", className: "bg-status-cancelled/15 text-status-cancelled border-status-cancelled/30" },
  refunded: { label: "Refunded", className: "bg-status-cancelled/15 text-status-cancelled border-status-cancelled/30" },
};

const BUSINESS_STATUS: Record<BusinessStatus, Meta> = {
  pending: { label: "Pending", className: "bg-yellow-accent/20 text-brown border-yellow-accent/50" },
  active: { label: "Active", className: "bg-status-ready/15 text-status-ready border-status-ready/30" },
  suspended: { label: "Suspended", className: "bg-status-cancelled/15 text-status-cancelled border-status-cancelled/30" },
};

const REWARD_STATUS: Record<LoyaltyRewardStatus, Meta> = {
  available: { label: "Available", className: "bg-status-ready/15 text-status-ready border-status-ready/30" },
  reserved: { label: "Reserved", className: "bg-yellow-accent/20 text-brown border-yellow-accent/50" },
  redeemed: { label: "Used", className: "bg-status-collected/15 text-muted-foreground border-status-collected/30" },
  expired: { label: "Expired", className: "bg-status-cancelled/15 text-status-cancelled border-status-cancelled/30" },
};

const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, Meta> = {
  trial: { label: "Trial", className: "bg-yellow-accent/20 text-brown border-yellow-accent/50" },
  active: { label: "Active", className: "bg-status-ready/15 text-status-ready border-status-ready/30" },
  overdue: { label: "Overdue", className: "bg-status-cancelled/15 text-status-cancelled border-status-cancelled/30" },
  cancelled: { label: "Cancelled", className: "bg-status-collected/15 text-muted-foreground border-status-collected/30" },
};

const MAPS: Record<BadgeKind, Record<string, Meta>> = {
  order: ORDER_STATUS,
  business: BUSINESS_STATUS,
  reward: REWARD_STATUS,
  subscription: SUBSCRIPTION_STATUS,
};

interface StatusBadgeProps {
  kind: BadgeKind;
  status: string;
  className?: string;
}

/** Colored badge for order, business, reward and subscription status. */
export function StatusBadge({ kind, status, className }: StatusBadgeProps) {
  const meta = MAPS[kind][status] ?? {
    label: status.replace(/_/g, " "),
    className: "bg-muted text-muted-foreground border-border",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize",
        meta.className,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}

export function orderStatusLabel(status: OrderStatus): string {
  return ORDER_STATUS[status]?.label ?? status;
}

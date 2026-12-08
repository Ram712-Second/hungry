import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, Gift, PartyPopper, Phone, Receipt } from "lucide-react";
import type { Order } from "@/types";
import type { LoyaltyLookup } from "@/services/loyaltyService";
import { orderService } from "@/services/orderService";
import { loyaltyService } from "@/services/loyaltyService";
import { DEFAULT_OUTLET_SLUG, businessName, outletName } from "@/services/context";
import { CustomerShell } from "@/components/shared/CustomerShell";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PriceText } from "@/components/shared/PriceText";
import { TokenBadge } from "@/components/customer/TokenBadge";
import { OrderTimeline } from "@/components/customer/OrderTimeline";
import { StampCard } from "@/components/customer/StampCard";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/constants";
import { errorMessage, formatDate, formatTime } from "@/lib/helpers";
import { formatINR } from "@/lib/format";

/** Statuses where polling can stop. */
const TERMINAL = ["collected", "cancelled", "refunded"];

/**
 * Order status (section 6.4): token number, live timeline, order lines, the
 * loyalty result and a "ready to collect" message. The page polls every 5
 * seconds because customers have no login and therefore no Realtime channel.
 */
export default function OrderStatusPage() {
  const { outletSlug = DEFAULT_OUTLET_SLUG, orderId = "" } = useParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [lookup, setLookup] = useState<LoyaltyLookup | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastLookupAt = useRef(0);

  const refresh = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const data = await orderService.getOrder(orderId);
        setOrder(data);
        // Loyalty changes only once payment is confirmed; refresh it at most
        // every 30 seconds so the 5 second poll stays inside the rate limit.
        if (data.customerPhone && Date.now() - lastLookupAt.current > 30_000) {
          lastLookupAt.current = Date.now();
          void loyaltyService
            .lookup(data.customerPhone, outletSlug)
            .then(setLookup)
            .catch(() => undefined);
        }
      } catch (err) {
        if (!silent) setError(errorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [orderId, outletSlug],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Live status: poll until the order reaches a terminal state.
  useEffect(() => {
    if (order && TERMINAL.includes(order.status)) return;
    const timer = setInterval(() => void refresh(true), 5000);
    return () => clearInterval(timer);
  }, [refresh, order?.status]);

  const rewardEarned = useMemo(() => {
    if (!order?.paidAt || !lookup) return null;
    const paid = new Date(order.paidAt).getTime();
    return (
      lookup.rewards.find(
        (reward) =>
          reward.status === "available" &&
          Math.abs(new Date(reward.earnedAt).getTime() - paid) < 120000,
      ) ?? null
    );
  }, [order, lookup]);

  const target = lookup?.settings.target ?? 7;
  const stampsEarned = order?.stampsEarned ?? 0;

  return (
    <CustomerShell
      businessName={order?.businessName ?? (order ? businessName(order.businessId) : BRAND.name)}
      outletName={order?.outletName ?? (order ? outletName(order.outletId) : undefined)}
    >
      <div className="space-y-4 px-4 py-4">
        {loading ? (
          <LoadingSkeleton variant="list" count={5} />
        ) : error ? (
          <ErrorState description={error} onRetry={() => void refresh()} />
        ) : !order ? (
          <EmptyState
            icon={<Receipt className="h-6 w-6" />}
            title="Order not found"
            description="We couldn't find this order. It may have expired — order again from the menu."
            action={
              <Button asChild>
                <Link to={`/m/${outletSlug}`}>Back to menu</Link>
              </Button>
            }
          />
        ) : (
          <>
            {order.tokenNumber > 0 ? (
              <TokenBadge token={order.tokenNumber} />
            ) : (
              <div className="rounded-xl border border-yellow-accent/50 bg-yellow-accent/15 px-4 py-4 text-center text-sm font-medium text-brown">
                Payment received — we're assigning your token…
              </div>
            )}

            <div className="flex items-center justify-center gap-2">
              <StatusBadge kind="order" status={order.status} />
              {order.paidAt ? (
                <span className="text-sm text-muted-foreground">
                  Paid at {formatTime(order.paidAt)}
                </span>
              ) : null}
            </div>

            {order.status === "ready" ? (
              <div className="flex items-center gap-2 rounded-xl border border-status-ready/30 bg-status-ready/10 px-4 py-3 text-sm font-medium text-status-ready">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                Your order is ready, please collect at the counter.
              </div>
            ) : null}

            <section className="rounded-xl border bg-card p-4">
              <h2 className="mb-3 font-heading text-sm font-semibold">Order progress</h2>
              <OrderTimeline status={order.status} />
            </section>

            <section className="rounded-xl border bg-card p-4">
              <h2 className="font-heading text-sm font-semibold">Your order</h2>
              <ul className="mt-3 space-y-2">
                {order.items.map((item, index) => (
                  <li
                    key={`${item.itemId}-${index}`}
                    className="flex items-center justify-between gap-3 text-sm"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-medium">{item.quantity} ×</span> {item.nameSnapshot}
                      {item.isFreeReward ? (
                        <span className="ml-2 text-xs font-semibold text-status-ready">FREE</span>
                      ) : null}
                    </span>
                    <PriceText
                      paise={item.isFreeReward ? 0 : item.unitPricePaise * item.quantity}
                      freeLabel
                    />
                  </li>
                ))}
              </ul>
              <div className="mt-3 space-y-1 border-t pt-3">
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatINR(order.subtotalPaise)}</span>
                </div>
                {order.discountPaise > 0 ? (
                  <div className="flex items-center justify-between text-sm text-status-ready">
                    <span>Free shawarma</span>
                    <span className="tabular-nums">−{formatINR(order.discountPaise)}</span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between font-heading text-base font-semibold">
                  <span>Total</span>
                  <PriceText paise={order.totalPaise} />
                </div>
              </div>
            </section>

            {lookup?.found ? (
              <section className="rounded-xl border border-brand/20 bg-brand/5 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-brand">
                  <Gift className="h-4 w-4" />
                  Loyalty
                </div>
                {stampsEarned > 0 ? (
                  <p className="mt-1 text-sm font-medium">
                    You earned {stampsEarned} {stampsEarned === 1 ? "stamp" : "stamps"}.{" "}
                    <span className="text-brand">
                      {lookup.account?.stampsCurrent ?? 0} of {target} done
                    </span>
                  </p>
                ) : (
                  <p className="mt-1 text-sm">
                    <span className="text-brand">
                      {lookup.account?.stampsCurrent ?? 0} of {target} done
                    </span>
                  </p>
                )}
                <StampCard
                  target={target}
                  stamps={lookup.account?.stampsCurrent ?? 0}
                  size="sm"
                  className="mt-2"
                />

                {rewardEarned ? (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-status-ready/30 bg-status-ready/10 px-3 py-2 text-sm font-medium text-status-ready">
                    <PartyPopper className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      You earned a free shawarma!
                      {rewardEarned.expiresAt
                        ? ` Valid until ${formatDate(rewardEarned.expiresAt)}.`
                        : ""}
                    </span>
                  </div>
                ) : null}
              </section>
            ) : null}

            <div className="rounded-xl border bg-card p-4">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Phone className="h-4 w-4" />
                Show token {order.tokenNumber} at the counter.
              </p>
            </div>

            <Button asChild className="h-12 w-full text-base">
              <Link to={`/m/${outletSlug}`}>Order again</Link>
            </Button>
          </>
        )}
      </div>
    </CustomerShell>
  );
}

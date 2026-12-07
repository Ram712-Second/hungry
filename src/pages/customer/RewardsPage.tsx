import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Gift, Loader2, Receipt, Search } from "lucide-react";
import type { CustomerMenu } from "@/services/menuService";
import type { LoyaltyLookup } from "@/services/loyaltyService";
import { menuService } from "@/services/menuService";
import { loyaltyService } from "@/services/loyaltyService";
import { DEFAULT_OUTLET_SLUG } from "@/services/context";
import { useCart } from "@/context/CartContext";
import { CustomerShell } from "@/components/shared/CustomerShell";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { PhoneInput, isValidIndianPhone } from "@/components/shared/PhoneInput";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { PriceText } from "@/components/shared/PriceText";
import { StampCard } from "@/components/customer/StampCard";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateShort, errorMessage } from "@/lib/helpers";
import { formatINR } from "@/lib/format";

/**
 * My loyalty card (section 6.5). Look up a phone to see the stamp card, the
 * rule text, every reward and the last 10 orders. No OTP needed to view.
 */
export default function RewardsPage() {
  const { outletSlug = DEFAULT_OUTLET_SLUG } = useParams();
  const { phone: savedPhone, setPhone } = useCart();

  const [menu, setMenu] = useState<CustomerMenu | null>(null);
  const [phone, setPhoneValue] = useState(savedPhone);
  const [lookup, setLookup] = useState<LoyaltyLookup | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);

  useEffect(() => {
    void menuService
      .getMenu(outletSlug)
      .then(setMenu)
      .catch(() => undefined);
  }, [outletSlug]);

  const check = useCallback(
    async (value: string) => {
      if (!isValidIndianPhone(value)) {
        setInputError("Enter a valid 10 digit mobile number.");
        return;
      }
      setInputError(null);
      setLoading(true);
      setError(null);
      try {
        const result = await loyaltyService.lookup(value);
        setLookup(result);
        setPhone(value);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [setPhone],
  );

  useEffect(() => {
    if (savedPhone && isValidIndianPhone(savedPhone)) void check(savedPhone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedPhone]);

  const settings = lookup?.settings ?? menu?.loyalty ?? null;
  const account = lookup?.account ?? null;
  const target = settings?.target ?? 7;

  return (
    <CustomerShell
      businessName={menu?.business.name ?? "Roll & Load"}
      logoUrl={menu?.business.logoUrl}
      outletName={menu?.outlet.name}
    >
      <div className="space-y-4 px-4 py-4">
        <div>
          <h1 className="font-heading text-xl font-semibold">My loyalty card</h1>
          <p className="text-sm text-muted-foreground">
            Enter your mobile number to see your stamps, rewards and orders.
          </p>
        </div>

        <form
          className="space-y-2 rounded-xl border bg-card p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void check(phone);
          }}
        >
          <PhoneInput
            value={phone}
            onChange={(value) => {
              setPhoneValue(value);
              if (inputError) setInputError(null);
            }}
            error={Boolean(inputError)}
          />
          {inputError ? (
            <p className="text-sm font-medium text-destructive">{inputError}</p>
          ) : null}
          <Button type="submit" className="h-11 w-full" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            View my card
          </Button>
        </form>

        {loading ? <LoadingSkeleton variant="cards" count={3} /> : null}

        {!loading && error ? <ErrorState description={error} onRetry={() => void check(phone)} /> : null}

        {!loading && !error && lookup && !lookup.found ? (
          <EmptyState
            icon={<Gift className="h-6 w-6" />}
            title="No loyalty card yet"
            description={`This number hasn't ordered before. Your card starts with your first order — buy ${target} shawarmas and get the next one free.`}
          />
        ) : null}

        {!loading && !error && lookup?.found && account && settings ? (
          <>
            <section className="rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-heading text-base font-semibold">
                    {lookup.customer?.name ?? "Your card"}
                  </p>
                  <p className="text-sm text-muted-foreground">{lookup.phone}</p>
                </div>
                <div className="text-right">
                  <p className="font-heading text-2xl font-bold tabular-nums text-brand">
                    {account.stampsCurrent} / {target}
                  </p>
                  <p className="text-xs text-muted-foreground">stamps</p>
                </div>
              </div>
              <StampCard target={target} stamps={account.stampsCurrent} className="mt-3" />
              <p className="mt-3 text-xs text-muted-foreground">
                {settings.target} shawarmas, {settings.dailyCap} per day, reward valid{" "}
                {settings.rewardExpiryDays ? `${settings.rewardExpiryDays} days` : "no expiry"}.
              </p>
            </section>

            <section className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border bg-card p-3 text-center">
                <p className="font-heading text-lg font-semibold tabular-nums">
                  {formatINR(account.totalSpentPaise)}
                </p>
                <p className="text-xs text-muted-foreground">Total spent</p>
              </div>
              <div className="rounded-xl border bg-card p-3 text-center">
                <p className="font-heading text-lg font-semibold tabular-nums">
                  {account.rewardsEarned}
                </p>
                <p className="text-xs text-muted-foreground">Rewards earned</p>
              </div>
              <div className="rounded-xl border bg-card p-3 text-center">
                <p className="font-heading text-lg font-semibold tabular-nums">
                  {account.rewardsUsed}
                </p>
                <p className="text-xs text-muted-foreground">Rewards used</p>
              </div>
            </section>

            <section className="rounded-xl border bg-card p-4">
              <h2 className="font-heading text-sm font-semibold">Rewards</h2>
              {lookup.rewards.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  No rewards yet. Collect {target} stamps to earn your first free shawarma.
                </p>
              ) : (
                <ul className="mt-3 divide-y">
                  {lookup.rewards.map((reward) => (
                    <li key={reward.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">Free shawarma</p>
                        <p className="text-xs text-muted-foreground">
                          Earned {formatDate(reward.earnedAt)}
                          {reward.expiresAt && reward.status === "available"
                            ? ` · expires ${formatDate(reward.expiresAt)}`
                            : ""}
                        </p>
                      </div>
                      <StatusBadge kind="reward" status={reward.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border bg-card p-4">
              <h2 className="flex items-center gap-2 font-heading text-sm font-semibold">
                <Receipt className="h-4 w-4" />
                Recent orders
              </h2>
              {lookup.recentOrders.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">No orders yet.</p>
              ) : (
                <ul className="mt-3 divide-y">
                  {lookup.recentOrders.map((order) => (
                    <li key={order.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">
                          Token {order.tokenNumber} ·{" "}
                          <span className="font-normal text-muted-foreground">
                            {formatDateShort(order.createdAt)}
                          </span>
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {order.items
                            .map((item) => `${item.quantity}× ${item.nameSnapshot}`)
                            .join(", ")}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <PriceText paise={order.totalPaise} className="text-sm" />
                        <StatusBadge kind="order" status={order.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : null}
      </div>
    </CustomerShell>
  );
}

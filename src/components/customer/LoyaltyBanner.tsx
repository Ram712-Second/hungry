import { useEffect, useState } from "react";
import { Gift, Loader2, PartyPopper } from "lucide-react";
import type { LoyaltyLookup } from "@/services/loyaltyService";
import type { LoyaltySettings } from "@/types";
import { loyaltyService } from "@/services/loyaltyService";
import { Button } from "@/components/ui/button";
import { PhoneInput, isValidIndianPhone } from "@/components/shared/PhoneInput";
import { StampCard } from "./StampCard";
import { errorMessage } from "@/lib/helpers";

interface LoyaltyBannerProps {
  settings: LoyaltySettings;
  /** Saved phone; when present the banner checks progress automatically. */
  defaultPhone?: string;
  /** Public outlet slug used by the loyalty lookup. */
  outletSlug?: string;
  rewardsHref?: string;
}

function ordinal(n: number): string {
  const suffixes = ["th", "st", "nd", "rd"];
  const value = n % 100;
  return `${n}${suffixes[(value - 20) % 10] ?? suffixes[value] ?? suffixes[0]}`;
}

/**
 * Offer banner with a "Check my free shawarma" box. Looks up the saved phone
 * automatically so a returning customer sees their progress right away.
 */
export function LoyaltyBanner({ settings, defaultPhone, outletSlug }: LoyaltyBannerProps) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(defaultPhone ?? "");
  const [loading, setLoading] = useState(false);
  const [lookup, setLookup] = useState<LoyaltyLookup | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(value: string) {
    if (!isValidIndianPhone(value)) {
      setError("Enter a valid 10 digit mobile number.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await loyaltyService.lookup(value, outletSlug);
      setLookup(result);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (defaultPhone && isValidIndianPhone(defaultPhone)) {
      setPhone(defaultPhone);
      void run(defaultPhone);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultPhone]);

  if (!settings.enabled) return null;

  const found = lookup?.found ?? false;

  return (
    <div className="rounded-xl border border-brand/20 bg-brand/5 p-4">
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-yellow-accent/30 text-brown">
          <Gift className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-sm font-semibold text-brand">Loyalty rewards</p>
          <p className="text-sm text-foreground">
            Buy {settings.target} shawarmas, get the {ordinal(settings.target + 1)} free.
          </p>
        </div>
      </div>

      {found && lookup?.account ? (
        <div className="mt-3 rounded-lg bg-background/70 p-3">
          <p className="text-sm font-semibold">
            Welcome back{lookup.customer?.name ? `, ${lookup.customer.name}` : ""}!{" "}
            <span className="text-brand">
              {lookup.account.stampsCurrent} of {settings.target} done
            </span>
          </p>
          <StampCard target={settings.target} stamps={lookup.account.stampsCurrent} size="sm" className="mt-2" />
          {lookup.rewards.some((r) => r.status === "available") ? (
            <p className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-status-ready">
              <PartyPopper className="h-4 w-4" />
              You have a free shawarma waiting!
            </p>
          ) : null}
        </div>
      ) : null}

      {lookup && !lookup.found ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No card yet for this number — your first order starts it.
        </p>
      ) : null}

      {open ? (
        <div className="mt-3 space-y-2">
          <p className="text-sm font-medium">Check my free shawarma</p>
          <PhoneInput
            value={phone}
            onChange={(value) => {
              setPhone(value);
              if (error) setError(null);
            }}
            error={Boolean(error)}
          />
          {error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}
          <div className="flex gap-2">
            <Button size="sm" onClick={() => run(phone)} disabled={loading} className="h-11 flex-1">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Check
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="h-11"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Close
            </Button>
          </div>
        </div>
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="mt-3 h-11 w-full border-brand/30 text-brand hover:bg-brand/10"
          onClick={() => setOpen(true)}
        >
          <Gift className="h-4 w-4" />
          Check my free shawarma
        </Button>
      )}
    </div>
  );
}

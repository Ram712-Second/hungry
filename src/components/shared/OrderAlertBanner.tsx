import { useLocation } from "react-router-dom";
import { BellRing, ChevronRight, Volume2, X } from "lucide-react";
import { useOrderAlerts } from "@/context/OrderAlertContext";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Global "new paid order" banner for owner/staff pages. Appears on top of the
 * current page, repeats the chime until acknowledged, and links to the kitchen.
 */
export function OrderAlertBanner() {
  const location = useLocation();
  const { alerts, soundEnabled, enableAlerts, dismissAlert, openKitchen } = useOrderAlerts();

  if (!alerts.length || location.pathname.startsWith("/kitchen")) return null;

  const order = alerts[0];
  const items = (order.items ?? []).reduce((sum, item) => sum + (item.quantity ?? 0), 0);
  const extra = alerts.length - 1;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={cn(
        "fixed left-1/2 top-20 z-50 w-[calc(100%-1.5rem)] max-w-lg -translate-x-1/2",
        "rounded-xl border border-brand/30 bg-background p-3 shadow-xl shadow-black/10",
        "animate-in slide-in-from-top-3 fade-in",
      )}
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand/10 text-brand">
          <BellRing className="h-5 w-5" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-semibold">
                New paid order #{order.tokenNumber ?? "—"}
                {extra > 0 ? (
                  <span className="ml-2 rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand">
                    +{extra} more
                  </span>
                ) : null}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {items > 0 ? `${items} item${items === 1 ? "" : "s"} · ` : ""}
                {formatINR(order.totalPaise)}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-mr-1 -mt-1 h-7 w-7 shrink-0"
              onClick={() => dismissAlert()}
              aria-label="Dismiss order alert"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" className="h-8" onClick={openKitchen}>
              Open kitchen
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            {!soundEnabled ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => void enableAlerts()}
              >
                <Volume2 className="h-3.5 w-3.5" />
                Enable sound
              </Button>
            ) : null}
            {extra > 0 ? (
              <span className="text-[11px] text-muted-foreground">
                {extra} more waiting
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

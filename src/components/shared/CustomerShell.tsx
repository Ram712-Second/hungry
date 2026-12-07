import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Moon, ShoppingBag, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTheme } from "./ThemeProvider";
import { SkipLink } from "./SkipLink";

interface CustomerShellProps {
  businessName: string;
  logoUrl?: string;
  outletName?: string;
  children: ReactNode;
  /** Cart button count; the button is hidden when 0 and showCart is false. */
  cartCount?: number;
  onCartClick?: () => void;
  rewardsHref?: string;
  /** Shown as a banner under the header (for example "Closed right now"). */
  banner?: ReactNode;
  className?: string;
}

/**
 * Mobile-first customer layout (360px design width) with the business logo
 * header, an optional closed banner and a cart button.
 */
export function CustomerShell({
  businessName,
  logoUrl,
  outletName,
  children,
  cartCount = 0,
  onCartClick,
  rewardsHref,
  banner,
  className,
}: CustomerShellProps) {
  const { mode, toggleMode } = useTheme();

  return (
    <div className={cn("customer-shell min-h-screen bg-muted/30", className)}>
      <SkipLink />
      <div className="mx-auto flex min-h-screen w-full max-w-[480px] flex-col bg-background shadow-sm">
        <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3">
            {logoUrl ? (
              <img src={logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
            ) : (
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand/15 font-heading text-sm font-semibold text-brand">
                {businessName.slice(0, 1)}
              </div>
            )}
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate font-heading text-base font-semibold">{businessName}</p>
              {outletName ? (
                <p className="truncate text-xs text-muted-foreground">{outletName}</p>
              ) : null}
            </div>

            {rewardsHref ? (
              <Button asChild variant="ghost" size="icon" aria-label="My loyalty card">
                <Link to={rewardsHref}>
                  <span className="text-lg leading-none" aria-hidden="true">
                    🎁
                  </span>
                </Link>
              </Button>
            ) : null}

            <Button
              variant="ghost"
              size="icon"
              onClick={toggleMode}
              aria-label={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              {mode === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>

            {onCartClick ? (
              <Button
                variant="outline"
                size="icon"
                onClick={onCartClick}
                className="relative"
                aria-label={`Open cart, ${cartCount} items`}
              >
                <ShoppingBag className="h-5 w-5" />
                {cartCount > 0 ? (
                  <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-semibold text-brand-foreground">
                    {cartCount}
                  </span>
                ) : null}
              </Button>
            ) : null}
          </div>
          {banner}
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 pb-24 outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}

import { Check, Gift } from "lucide-react";
import { cn } from "@/lib/utils";

interface StampCardProps {
  /** Stamps needed for a reward (LoyaltySettings.target). */
  target: number;
  /** Stamps filled right now. */
  stamps: number;
  size?: "sm" | "md";
  className?: string;
}

/**
 * The loyalty stamp card: `target` circles (filled for stamps earned) plus a
 * gift circle at the end that shows what the card is working towards.
 */
export function StampCard({ target, stamps, size = "md", className }: StampCardProps) {
  const filled = Math.max(0, Math.min(stamps, target));
  const circle = size === "md" ? "h-9 w-9" : "h-7 w-7";
  const icon = size === "md" ? "h-4 w-4" : "h-3.5 w-3.5";

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {Array.from({ length: target }).map((_, index) => {
        const isFilled = index < filled;
        return (
          <span
            key={index}
            aria-hidden
            className={cn(
              "grid place-items-center rounded-full border text-xs font-semibold transition-colors",
              circle,
              isFilled
                ? "border-transparent bg-brand text-brand-foreground"
                : "border-dashed border-border bg-muted text-muted-foreground",
            )}
          >
            {isFilled ? <Check className={icon} /> : index + 1}
          </span>
        );
      })}

      <span className="mx-0.5 text-muted-foreground">·</span>

      <span
        aria-hidden
        className={cn(
          "grid place-items-center rounded-full border border-yellow-accent/60 bg-yellow-accent/25 text-brown",
          circle,
        )}
        title={`Free item after ${target} stamps`}
      >
        <Gift className={icon} />
      </span>
    </div>
  );
}

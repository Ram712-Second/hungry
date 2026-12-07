import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

interface PriceTextProps {
  paise: number;
  className?: string;
  /** Optional strike-through original price (used on the cart sheet). */
  originalPaise?: number;
  freeLabel?: boolean;
}

/** Single place rupees are rendered (section 2). */
export function PriceText({ paise, className, originalPaise, freeLabel }: PriceTextProps) {
  const isFree = freeLabel && paise === 0;
  return (
    <span className={cn("font-heading font-semibold tabular-nums", className)}>
      {isFree ? (
        <span className="text-status-ready">FREE</span>
      ) : (
        <>
          {originalPaise != null && originalPaise !== paise ? (
            <span className="mr-1 text-muted-foreground line-through">{formatINR(originalPaise)}</span>
          ) : null}
          {formatINR(paise)}
        </>
      )}
    </span>
  );
}

import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

interface QuantityStepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Minus, number, plus. Touch targets are 44px (section 13) so it stays easy to
 * use at 360px. Going below `min` (default 0) removes the line via onChange.
 */
export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max = 99,
  disabled,
  size = "md",
  className,
}: QuantityStepperProps) {
  const buttonSize = size === "md" ? "h-11 w-11" : "h-9 w-9";
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && value < max;

  return (
    <div
      className={cn(
        "inline-flex items-center rounded-md border bg-background shadow-sm",
        className,
      )}
    >
      <button
        type="button"
        aria-label="Decrease quantity"
        disabled={!canDecrease}
        onClick={() => onChange(Math.max(min, value - 1))}
        className={cn(
          "grid place-items-center rounded-l-md text-brand transition-colors hover:bg-brand/10 disabled:pointer-events-none disabled:opacity-40",
          buttonSize,
        )}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span
        aria-live="polite"
        className="min-w-8 text-center font-heading text-base font-semibold tabular-nums"
      >
        {value}
      </span>
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={!canIncrease}
        onClick={() => onChange(Math.min(max, value + 1))}
        className={cn(
          "grid place-items-center rounded-r-md text-brand transition-colors hover:bg-brand/10 disabled:pointer-events-none disabled:opacity-40",
          buttonSize,
        )}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

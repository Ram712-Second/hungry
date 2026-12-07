import { cn } from "@/lib/utils";

interface TokenBadgeProps {
  token: number;
  label?: string;
  className?: string;
}

/** Large token number display ("Your token: 24"). */
export function TokenBadge({ token, label = "Your token", className }: TokenBadgeProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-yellow-accent/50 bg-yellow-accent/20 px-6 py-5 text-brown",
        className,
      )}
    >
      <span className="text-sm font-medium uppercase tracking-wide opacity-80">{label}</span>
      <span className="font-heading text-5xl font-bold tabular-nums leading-none sm:text-6xl">
        {token}
      </span>
    </div>
  );
}

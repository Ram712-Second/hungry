import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: ReactNode;
  hint?: string;
  /** Positive / negative trend shown next to the value. */
  trend?: { value: string; direction: "up" | "down" | "flat" };
  icon?: ReactNode;
  className?: string;
}

export function StatCard({ label, value, hint, trend, icon, className }: StatCardProps) {
  const TrendIcon =
    trend?.direction === "up" ? ArrowUpRight : trend?.direction === "down" ? ArrowDownRight : Minus;
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardContent className="flex items-start justify-between gap-3 p-4">
        <div className="min-w-0 space-y-1">
          <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </p>
          <p className="font-heading text-2xl font-semibold tabular-nums">{value}</p>
          {hint ? <p className="truncate text-xs text-muted-foreground">{hint}</p> : null}
          {trend ? (
            <p
              className={cn(
                "inline-flex items-center gap-1 text-xs font-medium",
                trend.direction === "up"
                  ? "text-status-ready"
                  : trend.direction === "down"
                    ? "text-status-cancelled"
                    : "text-muted-foreground",
              )}
            >
              <TrendIcon className="h-3.5 w-3.5" />
              {trend.value}
            </p>
          ) : null}
        </div>
        {icon ? (
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">
            {icon}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

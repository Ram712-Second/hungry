import { Bell, BellOff, BellRing, Volume2 } from "lucide-react";
import { useOrderAlerts } from "@/context/OrderAlertContext";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * Header control for kitchen order alerts. Shows a dot while sound is off, and
 * lets the user enable, test or disable the alert chime.
 */
export function OrderAlertButton() {
  const {
    available,
    soundEnabled,
    notificationPermission,
    enableAlerts,
    disableAlerts,
    testSound,
  } = useOrderAlerts();

  if (!available) return null;

  const notificationLabel =
    notificationPermission === "unsupported"
      ? "Browser notifications not supported"
      : notificationPermission === "granted"
        ? "Browser notifications allowed"
        : notificationPermission === "denied"
          ? "Browser notifications blocked"
          : "Browser notifications not enabled";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={soundEnabled ? "Order alerts on" : "Enable order alerts"}
          title={soundEnabled ? "Order alerts on" : "Enable order alerts"}
        >
          {soundEnabled ? <BellRing className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
          {!soundEnabled ? (
            <span
              className={cn(
                "absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-brand",
                "ring-2 ring-background",
              )}
            />
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span>Order alerts</span>
          <span className="text-xs font-normal text-muted-foreground">
            {soundEnabled ? "Sound is on for new paid orders" : "Sound is off"}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {!soundEnabled ? (
          <DropdownMenuItem onSelect={() => void enableAlerts()}>
            <BellRing className="h-4 w-4" />
            Enable alerts
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem onSelect={() => void testSound()}>
              <Volume2 className="h-4 w-4" />
              Test sound
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={disableAlerts}>
              <BellOff className="h-4 w-4" />
              Turn off sound
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
          {notificationLabel}
        </DropdownMenuLabel>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

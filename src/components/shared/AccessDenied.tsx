import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROLE_HOME } from "@/lib/constants";
import type { StaffRole } from "@/types";

interface AccessDeniedProps {
  role: StaffRole;
  onSignOut?: () => void;
  onGoHome?: () => void;
}

/** Shown when a logged-in user opens a page above their role. */
export function AccessDenied({ role, onSignOut, onGoHome }: AccessDeniedProps) {
  return (
    <div className="grid min-h-[70vh] place-items-center px-6">
      <div className="max-w-md space-y-4 text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-destructive/10 text-2xl">
          🔒
        </div>
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-semibold">Access denied</h1>
          <p className="text-sm text-muted-foreground">
            Your account role does not have permission to open this page. You are signed in as a{" "}
            <span className="font-medium text-foreground">{role}</span>.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {onGoHome ? (
            <Button onClick={onGoHome}>Go to my dashboard</Button>
          ) : (
            <Button asChild>
              <a href={ROLE_HOME[role] ?? "/login"}>Go to my dashboard</a>
            </Button>
          )}
          {onSignOut ? (
            <Button variant="outline" onClick={onSignOut}>
              Sign out
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function FullPageLoader({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        {label}
      </div>
    </div>
  );
}

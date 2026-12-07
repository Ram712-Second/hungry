import { Loader2, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/format";

interface MockGatewayDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  amountPaise: number;
  /** Called when the demo customer taps "Pay successfully". */
  onSuccess: () => void;
  /** Called when the demo customer taps "Fail payment". */
  onFailure: () => void;
  processing?: boolean;
  businessName?: string;
  /** Shown inside the popup, for example a failed-payment retry message. */
  error?: string | null;
}

/**
 * DEMO ONLY — stands in for the real payment gateway. A live build replaces
 * this with the Razorpay checkout, which returns the same success/failure result.
 */
export function MockGatewayDialog({
  open,
  onOpenChange,
  amountPaise,
  onSuccess,
  onFailure,
  processing,
  businessName = "Roll & Load",
  error,
}: MockGatewayDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !processing && onOpenChange(next)}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-brand/10 text-brand">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <DialogTitle className="text-center">Demo payment</DialogTitle>
          <DialogDescription className="text-center">
            Paying {businessName}. No real money moves in this demo.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border bg-muted/40 py-4 text-center">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Amount to pay</p>
          <p className="font-heading text-3xl font-bold tabular-nums">{formatINR(amountPaise)}</p>
        </div>

        {error ? (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <Button onClick={onSuccess} disabled={processing}>
            {processing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Pay successfully
          </Button>
          <Button variant="outline" onClick={onFailure} disabled={processing}>
            Fail payment
          </Button>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Demo buttons — a real gateway is connected later.
        </p>
      </DialogContent>
    </Dialog>
  );
}

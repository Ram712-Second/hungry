import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Bell,
  ChefHat,
  LogOut,
  Plus,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { Order, OrderStatus } from "@/types";
import { orderService } from "@/services/orderService";
import { businessService } from "@/services/businessService";
import { activeBusinessId, activeOutletId, outletName } from "@/services/context";
import { useAuth } from "@/context/AuthContext";
import { OrderCard } from "@/components/kitchen/OrderCard";
import { ErrorState, LoadingSkeleton } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { formatINR } from "@/lib/format";
import { errorMessage, formatDate, formatTime, todayISO } from "@/lib/helpers";

const POLL_MS = 5000;

/** One shared audio context, created on first use (browsers need a tap first). */
let audioCtx: AudioContext | null = null;
function ensureAudioContext(): AudioContext | null {
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/** Short beep built with the Web Audio API — no sound file needed. */
function playBeep() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume();
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    const start = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.4);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.42);
  } catch {
    /* audio is best-effort in the demo */
  }
}

/**
 * Kitchen screen (section 7.2) — a full-screen board with New / Preparing /
 * Ready columns, one-tap status buttons, a sound alert, the accepting-orders
 * switch, a live clock and a footer with today's orders and sales.
 */
export default function KitchenPage() {
  const navigate = useNavigate();
  const { session, logout } = useAuth();

  const businessId = session?.businessId ?? activeBusinessId();
  const outletId = useMemo(() => activeOutletId(), []);

  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState({ ordersToday: 0, salesTodayPaise: 0 });
  const [settingsName, setSettingsName] = useState("Roll & Load");
  const [logoUrl, setLogoUrl] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [accepting, setAccepting] = useState(true);
  const [savingAccepting, setSavingAccepting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const mutedRef = useRef(muted);
  const seenIds = useRef<Set<string>>(new Set());
  const initialized = useRef(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const [board, todayOrders, settings] = await Promise.all([
          orderService.listKitchenOrders(outletId),
          orderService.listOrders({ outletId, date: todayISO() }),
          businessService.getSettings(businessId),
        ]);

        setOrders(board);
        setSettingsName(settings.name);
        setLogoUrl(settings.logoUrl);
        setAccepting(settings.acceptingOrders);

        const countable = todayOrders.filter((o) =>
          ["paid", "preparing", "ready", "collected"].includes(o.status),
        );
        setStats({
          ordersToday: countable.length,
          salesTodayPaise: countable.reduce((sum, o) => sum + o.totalPaise, 0),
        });

        // Sound alert: beep when a new paid order appears (skip the first load).
        const paidIds = board.filter((o) => o.status === "paid").map((o) => o.id);
        const seen = seenIds.current;
        if (!initialized.current) {
          board.forEach((o) => seen.add(o.id));
          initialized.current = true;
        } else {
          const newcomers = paidIds.filter((id) => !seen.has(id));
          board.forEach((o) => seen.add(o.id));
          if (newcomers.length && !mutedRef.current) playBeep();
        }
      } catch (err) {
        if (!silent) setError(errorMessage(err));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [outletId, businessId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = setInterval(() => void load(true), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const columns = useMemo(
    () => [
      { key: "paid", title: "New", items: orders.filter((o) => o.status === "paid") },
      { key: "preparing", title: "Preparing", items: orders.filter((o) => o.status === "preparing") },
      { key: "ready", title: "Ready", items: orders.filter((o) => o.status === "ready") },
    ],
    [orders],
  );

  const advance = async (order: Order, next: OrderStatus, label: string) => {
    setBusyId(order.id);
    try {
      const updated = await orderService.updateStatus(order.id, next);
      setOrders((prev) =>
        next === "collected"
          ? prev.filter((o) => o.id !== updated.id)
          : prev.map((o) => (o.id === updated.id ? updated : o)),
      );
      toast.success(`#${order.tokenNumber} marked ${label.toLowerCase()}`);
      if (next === "collected") void load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const toggleAccepting = async (value: boolean) => {
    setSavingAccepting(true);
    try {
      await businessService.setAcceptingOrders(businessId, value);
      setAccepting(value);
      toast.success(value ? "Now accepting orders" : "New orders paused");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSavingAccepting(false);
    }
  };

  const simulate = async () => {
    setSimulating(true);
    try {
      const order = await orderService.simulateOrder(outletId);
      seenIds.current.add(order.id);
      setOrders((prev) => [...prev, order]);
      if (!mutedRef.current) playBeep();
      toast.success(`New demo order #${order.tokenNumber}`);
      void load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSimulating(false);
    }
  };

  const signOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <header className="sticky top-0 z-20 border-b bg-background">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {logoUrl ? (
              <img src={logoUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
            ) : (
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand/10 text-brand">
                <ChefHat className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-heading text-base font-semibold">{settingsName}</p>
              <p className="truncate text-xs text-muted-foreground">
                Kitchen · {outletName(outletId)}
              </p>
            </div>
          </div>

          <div className="ml-auto text-right">
            <p className="font-heading text-lg font-semibold tabular-nums">{formatTime(now)}</p>
            <p className="text-xs text-muted-foreground">{formatDate(now)}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t px-4 py-2">
          <label className="flex items-center gap-2 text-sm font-medium">
            <Switch
              checked={accepting}
              onCheckedChange={(value) => void toggleAccepting(value)}
              disabled={savingAccepting}
              aria-label="Accepting orders"
            />
            Accepting orders
          </label>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              variant={muted ? "outline" : "secondary"}
              size="sm"
              className="h-11"
              onClick={() => setMuted((prev) => !prev)}
              aria-pressed={muted}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {muted ? "Muted" : "Sound on"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-11"
              onClick={() => {
                playBeep();
                toast.success("Test sound played");
              }}
            >
              <Bell className="h-4 w-4" />
              Test sound
            </Button>
            <Button size="sm" className="h-11" onClick={() => void simulate()} disabled={simulating}>
              <Plus className="h-4 w-4" />
              Simulate new order
            </Button>
            <Button variant="ghost" size="sm" className="h-11" onClick={() => void signOut()}>
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 p-4">
        {loading ? (
          <LoadingSkeleton variant="cards" count={6} />
        ) : error ? (
          <ErrorState description={error} onRetry={() => void load()} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            {columns.map((column) => (
              <section key={column.key} className="flex flex-col gap-3">
                <h2 className="flex items-center justify-between rounded-lg border bg-background px-3 py-2">
                  <span className="font-heading text-sm font-semibold uppercase tracking-wide">
                    {column.title}
                  </span>
                  <span className="grid h-6 min-w-6 place-items-center rounded-full bg-brand/10 px-2 text-xs font-semibold text-brand tabular-nums">
                    {column.items.length}
                  </span>
                </h2>

                {column.items.length === 0 ? (
                  <div className="rounded-xl border border-dashed bg-background/60 px-4 py-8 text-center text-sm text-muted-foreground">
                    No orders here.
                  </div>
                ) : (
                  column.items.map((order) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      now={now}
                      busy={busyId === order.id}
                      onAdvance={(o, next, label) => void advance(o, next, label)}
                    />
                  ))
                )}
              </section>
            ))}
          </div>
        )}
      </main>

      <footer className="sticky bottom-0 z-20 flex items-center gap-6 border-t bg-background px-4 py-3 text-sm">
        <div>
          <span className="text-muted-foreground">Orders today:</span>{" "}
          <span className="font-heading text-base font-semibold tabular-nums">
            {stats.ordersToday}
          </span>
        </div>
        <div>
          <span className="text-muted-foreground">Sales today:</span>{" "}
          <span className="font-heading text-base font-semibold tabular-nums">
            {formatINR(stats.salesTodayPaise)}
          </span>
        </div>
        <span className="ml-auto hidden text-xs text-muted-foreground sm:block">
          Live board · updates every few seconds
        </span>
      </footer>
    </div>
  );
}

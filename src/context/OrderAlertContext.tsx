import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import type { Order } from "@/types";
import { supabase } from "@/lib/supabase";
import { playAlertSound, unlockAlertAudio } from "@/lib/alertSound";
import { orderService, indiaToday } from "@/services/orderService";
import { useAuth } from "@/context/AuthContext";

const STORAGE_KEY = "rl-order-alerts";
const POLL_MS = 15000;
const REPEAT_MS = 12000;
const ACTIVE_STATUSES = ["paid", "preparing", "ready"];

interface OrderAlertValue {
  /** True when the signed-in user can receive kitchen alerts. */
  available: boolean;
  alerts: Order[];
  soundEnabled: boolean;
  notificationPermission: NotificationPermission | "unsupported";
  enableAlerts: () => Promise<void>;
  disableAlerts: () => void;
  testSound: () => Promise<void>;
  dismissAlert: (id?: string) => void;
  clearAlerts: () => void;
  openKitchen: () => void;
}

const OrderAlertContext = createContext<OrderAlertValue | undefined>(undefined);

function itemCount(order: Order): number {
  return (order.items ?? []).reduce((sum, item) => sum + (item.quantity ?? 0), 0);
}

function paidOrderFromRow(row: {
  id?: string;
  token_number?: number | null;
  total_paise?: number;
  status?: string;
}): Order | null {
  if (!row.id || row.status !== "paid") return null;
  return {
    id: row.id,
    outletId: "",
    businessId: "",
    customerId: "",
    customerName: "",
    customerPhone: "",
    orderDate: indiaToday(),
    tokenNumber: row.token_number ?? 0,
    status: "paid",
    subtotalPaise: row.total_paise ?? 0,
    discountPaise: 0,
    totalPaise: row.total_paise ?? 0,
    paymentMethod: "upi",
    paidAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    items: [],
  };
}

/**
 * Listens for new paid orders while a staff/owner page is open and shows a
 * global banner + sound. Realtime delivers immediately; a 15-second poll is the
 * fallback. The kitchen page has its own full board, so alerts are suppressed
 * there to avoid double sounds.
 */
export function OrderAlertProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const available =
    !!session &&
    !!session.businessId &&
    (session.role === "owner" || session.role === "staff");
  const businessId = session?.businessId ?? null;
  const onKitchen = location.pathname.startsWith("/kitchen");

  const [alerts, setAlerts] = useState<Order[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | "unsupported"
  >(() =>
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );

  const seenRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const soundEnabledRef = useRef(soundEnabled);
  const onKitchenRef = useRef(onKitchen);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    onKitchenRef.current = onKitchen;
    if (onKitchen) setAlerts([]);
  }, [onKitchen]);

  const notify = useCallback((orders: Order[]) => {
    if (!orders.length || onKitchenRef.current) return;

    setAlerts((prev) => {
      const known = new Set(prev.map((order) => order.id));
      const fresh = orders.filter((order) => !known.has(order.id));
      return fresh.length ? [...prev, ...fresh] : prev;
    });

    if (soundEnabledRef.current) playAlertSound();

    if (
      document.hidden &&
      typeof Notification !== "undefined" &&
      Notification.permission === "granted"
    ) {
      const order = orders[0];
      const count = itemCount(order);
      const body = `#${order.tokenNumber ?? "—"} · ${
        count > 0 ? `${count} item${count === 1 ? "" : "s"} · ` : ""
      }₹${Math.round(order.totalPaise / 100)}`;
      try {
        const notification = new Notification("New paid order", {
          body,
          tag: `order-${order.id}`,
          icon: "/logo.jpg",
        });
        notification.onclick = () => {
          window.focus();
          navigate("/kitchen");
        };
      } catch {
        /* notification is best-effort */
      }
    }
  }, [navigate]);

  // Load today's active orders once so a page refresh does not replay old
  // orders, then subscribe to realtime and poll as a fallback.
  useEffect(() => {
    // The kitchen page has its own board and sound; skip the global listener
    // there to avoid duplicate queries and chimes.
    if (!available || !businessId || onKitchen) {
      seenRef.current = new Set();
      initializedRef.current = false;
      setAlerts([]);
      return;
    }

    let cancelled = false;
    seenRef.current = new Set();
    initializedRef.current = false;

    const baseline = async () => {
      try {
        const rows = await orderService.listOrders({ businessId, date: indiaToday() });
        if (cancelled) return;
        rows
          .filter((order) => ACTIVE_STATUSES.includes(order.status))
          .forEach((order) => seenRef.current.add(order.id));
      } catch {
        /* start polling anyway; only new rows will alert */
      } finally {
        if (!cancelled) initializedRef.current = true;
      }
    };

    void baseline();

    const poll = async () => {
      if (!initializedRef.current) return;
      try {
        const rows = await orderService.listOrders({ businessId, date: indiaToday() });
        if (cancelled) return;
        const newcomers = rows.filter(
          (order) =>
            ACTIVE_STATUSES.includes(order.status) && !seenRef.current.has(order.id),
        );
        rows.forEach((order) => seenRef.current.add(order.id));
        if (newcomers.length) notify(newcomers);
      } catch {
        /* ignore; realtime or the next poll may recover */
      }
    };

    const timer = setInterval(() => void poll(), POLL_MS);

    const channel = supabase
      .channel(`order-alerts-${businessId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `business_id=eq.${businessId}`,
        },
        (payload) => {
          const row = payload.new as {
            id?: string;
            status?: string;
            token_number?: number | null;
            total_paise?: number;
          };
          if (!row.id || row.status !== "paid") return;
          if (seenRef.current.has(row.id)) return;
          seenRef.current.add(row.id);

          void orderService
            .getOrder(row.id)
            .then((order) => notify([order]))
            .catch(() => {
              const fallback = paidOrderFromRow(row);
              if (fallback) notify([fallback]);
            });
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [available, businessId, notify, onKitchen]);

  // While the app is visible, repeat the chime until someone acknowledges the
  // banner. Hidden tabs rely on the system notification instead.
  useEffect(() => {
    if (!alerts.length || !soundEnabled || onKitchen) return;
    const timer = setInterval(() => {
      if (!document.hidden) playAlertSound();
    }, REPEAT_MS);
    return () => clearInterval(timer);
  }, [alerts.length, soundEnabled, onKitchen]);

  // A single user gesture anywhere unlocks audio after a reload.
  useEffect(() => {
    if (!soundEnabled) return;
    const unlock = () => void unlockAlertAudio(false);
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, [soundEnabled]);

  const enableAlerts = useCallback(async () => {
    const ok = await unlockAlertAudio(true);
    if (ok) {
      setSoundEnabled(true);
      try {
        localStorage.setItem(STORAGE_KEY, "true");
      } catch {
        /* ignore storage failures */
      }
      toast.success("Order alerts enabled on this device.");
    } else {
      toast.error("This browser blocked audio. Tap the bell again after interacting with the page.");
    }

    if (typeof Notification !== "undefined") {
      try {
        const permission =
          Notification.permission === "default"
            ? await Notification.requestPermission()
            : Notification.permission;
        setNotificationPermission(permission);
        if (permission === "denied") {
          toast.info("Browser notifications are blocked; in-app banners still work.");
        }
      } catch {
        setNotificationPermission(Notification.permission);
      }
    }
  }, []);

  const disableAlerts = useCallback(() => {
    setSoundEnabled(false);
    try {
      localStorage.setItem(STORAGE_KEY, "false");
    } catch {
      /* ignore */
    }
    toast.info("Order alert sound turned off. Banners still appear.");
  }, []);

  const testSound = useCallback(async () => {
    const ok = await unlockAlertAudio(true);
    if (ok) {
      setSoundEnabled(true);
      try {
        localStorage.setItem(STORAGE_KEY, "true");
      } catch {
        /* ignore */
      }
      toast.success("Test chime played.");
    } else {
      toast.error("Tap the page first, then press Test sound again.");
    }
  }, []);

  const dismissAlert = useCallback((id?: string) => {
    setAlerts((prev) => (id ? prev.filter((order) => order.id !== id) : prev.slice(1)));
  }, []);

  const clearAlerts = useCallback(() => setAlerts([]), []);

  const openKitchen = useCallback(() => {
    setAlerts([]);
    navigate("/kitchen");
  }, [navigate]);

  const value = useMemo<OrderAlertValue>(
    () => ({
      available,
      alerts,
      soundEnabled,
      notificationPermission,
      enableAlerts,
      disableAlerts,
      testSound,
      dismissAlert,
      clearAlerts,
      openKitchen,
    }),
    [
      available,
      alerts,
      soundEnabled,
      notificationPermission,
      enableAlerts,
      disableAlerts,
      testSound,
      dismissAlert,
      clearAlerts,
      openKitchen,
    ],
  );

  return (
    <OrderAlertContext.Provider value={value}>
      {children}
    </OrderAlertContext.Provider>
  );
}

export function useOrderAlerts(): OrderAlertValue {
  const context = useContext(OrderAlertContext);
  if (!context) throw new Error("useOrderAlerts must be used inside OrderAlertProvider");
  return context;
}

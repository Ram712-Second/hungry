import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CartLine, MenuItem } from "@/types";

const CART_KEY = "rl.cart.v2";
const PHONE_KEY = "rl.phone.v2";

interface StoredCart {
  outletSlug: string;
  lines: CartLine[];
}

interface CartContextValue {
  /** Cart lines for the outlet currently being browsed. */
  lines: CartLine[];
  outletSlug: string | null;
  totalItems: number;
  subtotalPaise: number;
  /** Saved customer phone (used to prefill checkout and show "Welcome back"). */
  phone: string;
  setPhone: (phone: string) => void;
  addItem: (item: MenuItem, outletSlug: string) => void;
  setQuantity: (itemId: string, quantity: number) => void;
  removeItem: (itemId: string) => void;
  clear: () => void;
  /** Loads the persisted cart for an outlet slug (called by the menu page). */
  hydrate: (outletSlug: string) => void;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

function readStored(): StoredCart {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return { outletSlug: "", lines: [] };
    const parsed = JSON.parse(raw) as StoredCart;
    return { outletSlug: parsed.outletSlug ?? "", lines: parsed.lines ?? [] };
  } catch {
    return { outletSlug: "", lines: [] };
  }
}

function writeStored(cart: StoredCart) {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch {
    /* ignore */
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [outletSlug, setOutletSlug] = useState<string | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [phone, setPhoneState] = useState<string>("");
  const [ready, setReady] = useState(false);

  // Restore phone number immediately.
  useEffect(() => {
    setPhoneState(localStorage.getItem(PHONE_KEY) ?? "");
    setReady(true);
  }, []);

  // The persisted cart is loaded once the customer opens a specific outlet.
  const hydrate = useCallback((slug: string) => {
    const stored = readStored();
    if (stored.outletSlug === slug) {
      setOutletSlug(slug);
      setLines(stored.lines);
    } else {
      setOutletSlug(slug);
      setLines([]);
    }
  }, []);

  useEffect(() => {
    if (!ready || !outletSlug) return;
    writeStored({ outletSlug, lines });
  }, [lines, outletSlug, ready]);

  const persist = useCallback(
    (next: CartLine[]) => {
      setLines(next);
      if (outletSlug) writeStored({ outletSlug, lines: next });
    },
    [outletSlug],
  );

  const setPhone = useCallback((value: string) => {
    setPhoneState(value);
    try {
      if (value) localStorage.setItem(PHONE_KEY, value);
      else localStorage.removeItem(PHONE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const addItem = useCallback(
    (item: MenuItem, slug: string) => {
      const base = outletSlug === slug ? lines : [];
      if (outletSlug !== slug) setOutletSlug(slug);
      const existing = base.find((line) => line.itemId === item.id);
      const next = existing
        ? base.map((line) =>
            line.itemId === item.id ? { ...line, quantity: line.quantity + 1 } : line,
          )
        : [
            ...base,
            {
              itemId: item.id,
              name: item.name,
              unitPricePaise: item.pricePaise,
              quantity: 1,
              isVeg: item.isVeg,
              countsForLoyalty: item.countsForLoyalty,
              imageUrl: item.imageUrl,
            },
          ];
      persist(next);
    },
    [lines, outletSlug, persist],
  );

  const setQuantity = useCallback(
    (itemId: string, quantity: number) => {
      const next =
        quantity <= 0
          ? lines.filter((line) => line.itemId !== itemId)
          : lines.map((line) => (line.itemId === itemId ? { ...line, quantity } : line));
      persist(next);
    },
    [lines, persist],
  );

  const removeItem = useCallback(
    (itemId: string) => {
      persist(lines.filter((line) => line.itemId !== itemId));
    },
    [lines, persist],
  );

  const clear = useCallback(() => {
    persist([]);
  }, [persist]);

  const totalItems = useMemo(() => lines.reduce((sum, line) => sum + line.quantity, 0), [lines]);
  const subtotalPaise = useMemo(
    () => lines.reduce((sum, line) => sum + line.unitPricePaise * line.quantity, 0),
    [lines],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      outletSlug,
      totalItems,
      subtotalPaise,
      phone,
      setPhone,
      addItem,
      setQuantity,
      removeItem,
      clear,
      hydrate,
    }),
    [lines, outletSlug, totalItems, subtotalPaise, phone, setPhone, addItem, setQuantity, removeItem, clear, hydrate],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside <CartProvider>");
  return context;
}

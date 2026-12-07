import type { CartLine, Order, OrderItem, OrderStatus, PaymentMethod } from "@/types";
import { db } from "@/mock/db";
import { todayISO } from "@/lib/helpers";
import { fail, withDelay, withMutation } from "./api";
import { activeBusinessId } from "./context";
import { loyaltyService } from "./loyaltyService";

export interface CreateOrderInput {
  outletId: string;
  cart: CartLine[];
  customerName: string;
  customerPhone: string;
  paymentMethod?: PaymentMethod;
  /** Reward being redeemed on this order (optional). */
  redeemRewardId?: string | null;
  /** Which loyalty line is free (optional, only when redeeming a reward). */
  freeItemId?: string | null;
}

export interface OrderFilters {
  businessId?: string;
  outletId?: string;
  date?: string;
  status?: OrderStatus | "all";
  search?: string;
}

const KITCHEN_STATUSES: OrderStatus[] = ["paid", "preparing", "ready"];

/** Cart + reward used at checkout, kept out of the persisted order shape. */
const pendingCarts = new Map<string, CartLine[]>();
const pendingRewards = new Map<string, string | null>();

function nextToken(outletId: string, date: string): number {
  const tokens = db.orders
    .filter((o) => o.outletId === outletId && o.orderDate === date)
    .map((o) => o.tokenNumber);
  return tokens.length ? Math.max(...tokens) + 1 : 1;
}

function ensureCustomer(businessId: string, phone: string, name: string): string {
  const existing = db.customers.find((c) => c.phone === phone && c.businessId === businessId);
  if (existing) {
    if (name && existing.name !== name) existing.name = name;
    return existing.id;
  }
  const id = `c_${Math.random().toString(36).slice(2, 9)}`;
  db.customers.push({ id, businessId, phone, name: name || "Guest" });
  return id;
}

/**
 * Builds order lines. When a reward is redeemed the chosen item becomes one
 * free line (price 0, no stamps); any extra quantity stays payable.
 */
function cartToItems(cart: CartLine[], freeItemId?: string | null): OrderItem[] {
  const items: OrderItem[] = [];
  cart.forEach((line) => {
    if (freeItemId && line.itemId === freeItemId && line.countsForLoyalty) {
      items.push({
        itemId: line.itemId,
        nameSnapshot: line.name,
        unitPricePaise: 0,
        quantity: 1,
        isFreeReward: true,
        countsForLoyalty: false,
      });
      if (line.quantity > 1) {
        items.push({
          itemId: line.itemId,
          nameSnapshot: line.name,
          unitPricePaise: line.unitPricePaise,
          quantity: line.quantity - 1,
          isFreeReward: false,
          countsForLoyalty: line.countsForLoyalty,
        });
      }
      return;
    }
    items.push({
      itemId: line.itemId,
      nameSnapshot: line.name,
      unitPricePaise: line.unitPricePaise,
      quantity: line.quantity,
      isFreeReward: false,
      countsForLoyalty: line.countsForLoyalty,
    });
  });
  return items;
}

/** The cart as loyalty sees it — the free shawarma must not earn stamps. */
function loyaltyCart(cart: CartLine[], freeItemId?: string | null): CartLine[] {
  return cart.map((line) =>
    freeItemId && line.itemId === freeItemId ? { ...line, isFreeReward: true } : line,
  );
}

export const orderService = {
  /** Checkout: creates an unpaid order. Payment happens in payOrder. */
  async createOrder(input: CreateOrderInput): Promise<Order> {
    const outlet = db.outlets.find((o) => o.id === input.outletId);
    if (!outlet) fail("This outlet is no longer available.");
    if (!input.cart.length) fail("Your cart is empty.");

    const date = todayISO();
    const customerId = ensureCustomer(outlet.businessId, input.customerPhone, input.customerName);
    const freeItemId = input.redeemRewardId ? input.freeItemId ?? null : null;
    const items = cartToItems(input.cart, freeItemId);

    const subtotalPaise = items.reduce((sum, i) => sum + i.unitPricePaise * i.quantity, 0);
    const discountPaise = items
      .filter((i) => i.isFreeReward)
      .reduce(
        (sum, i) =>
          sum + (input.cart.find((c) => c.itemId === i.itemId)?.unitPricePaise ?? 0) * i.quantity,
        0,
      );

    const order: Order = {
      id: `ord_${Math.random().toString(36).slice(2, 9)}`,
      outletId: outlet.id,
      businessId: outlet.businessId,
      customerId,
      customerName: input.customerName || "Guest",
      customerPhone: input.customerPhone,
      orderDate: date,
      tokenNumber: nextToken(outlet.id, date),
      status: "pending_payment",
      subtotalPaise,
      discountPaise,
      totalPaise: subtotalPaise - discountPaise,
      paymentMethod: input.paymentMethod ?? "upi",
      paidAt: null,
      createdAt: new Date().toISOString(),
      items,
    };

    await withMutation(null);
    db.orders.push(order);
    pendingCarts.set(order.id, loyaltyCart(input.cart, freeItemId));
    pendingRewards.set(order.id, input.redeemRewardId ?? null);
    return withMutation({ ...order, items: [...order.items] });
  },

  /** Dummy gateway result. Failure keeps the order unpaid and the cart intact. */
  async payOrder(orderId: string, success: boolean): Promise<Order> {
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) fail("We couldn't find that order.");
    await withMutation(null);

    if (!success) {
      fail("Payment failed. Please try again.");
    }

    order.status = "paid";
    order.paidAt = new Date().toISOString();

    const cart = pendingCarts.get(orderId) ?? [];
    const redeemRewardId = pendingRewards.get(orderId) ?? null;
    const { stampsEarned } = loyaltyService.applyOrderLoyalty(order, cart, redeemRewardId);
    order.stampsEarned = stampsEarned;

    pendingCarts.delete(orderId);
    pendingRewards.delete(orderId);
    db.auditLogs.unshift({
      id: `a_${Math.random().toString(36).slice(2, 9)}`,
      actor: order.customerName,
      action: `New order #${order.tokenNumber}`,
      businessId: order.businessId,
      at: order.paidAt,
      details: `Paid ₹${order.totalPaise / 100} via ${order.paymentMethod}`,
      actionType: "order",
    });

    return withMutation({ ...order, items: [...order.items] });
  },

  async getOrder(id: string): Promise<Order> {
    const order = db.orders.find((o) => o.id === id);
    await withDelay(null);
    if (!order) fail("We couldn't find that order.");
    return { ...order, items: [...order.items] };
  },

  async listOrders(filters: OrderFilters = {}): Promise<Order[]> {
    const businessId = filters.businessId ?? activeBusinessId();
    let rows = db.orders.filter((o) => o.businessId === businessId);
    if (filters.outletId) rows = rows.filter((o) => o.outletId === filters.outletId);
    if (filters.date) rows = rows.filter((o) => o.orderDate === filters.date);
    if (filters.status && filters.status !== "all") rows = rows.filter((o) => o.status === filters.status);
    if (filters.search) {
      const term = filters.search.trim().toLowerCase();
      rows = rows.filter(
        (o) => o.customerPhone.includes(term) || String(o.tokenNumber).includes(term) || o.id.includes(term),
      );
    }
    rows = rows.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return withDelay(rows.map((o) => ({ ...o, items: [...o.items] })));
  },

  /** Kitchen board: paid / preparing / ready orders for one outlet today. */
  async listKitchenOrders(outletId: string): Promise<Order[]> {
    const date = todayISO();
    const rows = db.orders
      .filter(
        (o) => o.outletId === outletId && o.orderDate === date && KITCHEN_STATUSES.includes(o.status),
      )
      .sort(
        (a, b) =>
          new Date(a.paidAt ?? a.createdAt).getTime() - new Date(b.paidAt ?? b.createdAt).getTime(),
      );
    return withDelay(
      rows.map((o) => ({ ...o, items: [...o.items] })),
      200,
    );
  },

  async updateStatus(id: string, status: OrderStatus): Promise<Order> {
    const order = db.orders.find((o) => o.id === id);
    if (!order) fail("We couldn't find that order.");
    await withMutation(null, 260);
    order.status = status;
    if (status === "collected" && !order.paidAt) order.paidAt = new Date().toISOString();
    return withMutation({ ...order, items: [...order.items] }, 200);
  },

  async cancelOrder(id: string): Promise<Order> {
    const order = db.orders.find((o) => o.id === id);
    if (!order) fail("We couldn't find that order.");
    await withMutation(null);
    order.status = "cancelled";
    return withMutation({ ...order, items: [...order.items] });
  },

  async refundOrder(id: string): Promise<Order> {
    const order = db.orders.find((o) => o.id === id);
    if (!order) fail("We couldn't find that order.");
    await withMutation(null);
    order.status = "refunded";
    return withMutation({ ...order, items: [...order.items] });
  },

  /** DEMO ONLY — kitchen "Simulate new order" button. */
  async simulateOrder(outletId: string): Promise<Order> {
    const outlet = db.outlets.find((o) => o.id === outletId);
    if (!outlet) fail("Outlet not found.");
    const items = db.menuItems.filter((m) => m.businessId === outlet.businessId && m.isActive);
    if (!items.length) fail("No menu items to order.");
    const chosen = items.slice(0, Math.min(items.length, 2));
    const date = todayISO();
    const names = ["Kiran", "Neha", "Zoya", "Manav", "Pooja", "Tarun"];
    const name = names[Math.floor(Math.random() * names.length)];
    const phone = `9${Math.floor(100000000 + Math.random() * 899999999)}`;
    const customerId = ensureCustomer(outlet.businessId, phone, name);
    const total = chosen.reduce((s, i) => s + i.pricePaise, 0);

    const order: Order = {
      id: `ord_${Math.random().toString(36).slice(2, 9)}`,
      outletId: outlet.id,
      businessId: outlet.businessId,
      customerId,
      customerName: name,
      customerPhone: phone,
      orderDate: date,
      tokenNumber: nextToken(outlet.id, date),
      status: "paid",
      subtotalPaise: total,
      discountPaise: 0,
      totalPaise: total,
      paymentMethod: "upi",
      paidAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      items: chosen.map((i) => ({
        itemId: i.id,
        nameSnapshot: i.name,
        unitPricePaise: i.pricePaise,
        quantity: 1,
        isFreeReward: false,
        countsForLoyalty: i.countsForLoyalty,
      })),
    };
    await withMutation(null, 200);
    db.orders.push(order);
    return withMutation({ ...order, items: [...order.items] }, 200);
  },
};

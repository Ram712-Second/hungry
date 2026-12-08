import type { CartLine, Order, OrderItem, OrderStatus, PaymentMethod } from "@/types";
import { supabase } from "@/lib/supabase";
import { invokeFunction, throwIfError } from "./backend";
import { activeBusinessId, activeOutletSlug } from "./context";

export interface CreateOrderInput {
  outletId: string;
  /** Public outlet slug (route param). Falls back to the remembered outlet. */
  outletSlug?: string;
  cart: CartLine[];
  customerName: string;
  customerPhone: string;
  paymentMethod?: PaymentMethod;
  /** Reward being redeemed on this order (optional). */
  redeemRewardId?: string | null;
  /** Which loyalty line is free (optional, only when redeeming a reward). */
  freeItemId?: string | null;
  /** Code returned by send-otp / verify-otp when the business requires it. */
  otpToken?: string | null;
}

export interface CreateOrderResult extends Order {
  razorpayOrderId: string | null;
  razorpayKeyId: string | null;
}

export interface OrderFilters {
  businessId?: string;
  outletId?: string;
  date?: string;
  status?: OrderStatus | "all";
  search?: string;
}

const KITCHEN_STATUSES: OrderStatus[] = ["paid", "preparing", "ready"];

/** Today as a business day in India (the database uses the same rule). */
export function indiaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}

interface GetOrderResponse {
  id: string;
  status: OrderStatus;
  tokenNumber: number | null;
  subtotalPaise: number;
  discountPaise: number;
  totalPaise: number;
  orderDate: string;
  createdAt: string;
  paidAt: string | null;
  businessId: string;
  outletId: string;
  customerId: string;
  customerPhone: string | null;
  businessName: string | null;
  outletName: string | null;
  items: {
    itemId: string | null;
    nameSnapshot: string;
    unitPricePaise: number;
    quantity: number;
    isFreeReward: boolean;
    countsForLoyalty: boolean;
  }[];
  stampsEarned: number;
}

interface OrderRow {
  id: string;
  business_id: string;
  outlet_id: string;
  customer_id: string;
  order_date: string;
  token_number: number | null;
  status: OrderStatus;
  subtotal_paise: number;
  discount_paise: number;
  total_paise: number;
  created_at: string;
  paid_at: string | null;
  stamps_earned: number | null;
  customers: { name: string | null; phone: string | null } | { name: string | null; phone: string | null }[] | null;
  order_items: {
    item_id: string | null;
    name_snapshot: string;
    unit_price_paise: number;
    quantity: number;
    is_free_reward: boolean;
    counts_for_loyalty: boolean;
  }[] | null;
  payments: { method: string | null; status: string }[] | null;
}

const ORDER_SELECT =
  "id, business_id, outlet_id, customer_id, order_date, token_number, status, subtotal_paise, discount_paise, total_paise, created_at, paid_at, stamps_earned, customers(name, phone), order_items(item_id, name_snapshot, unit_price_paise, quantity, is_free_reward, counts_for_loyalty), payments(method, status)";

function first<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? value[0] ?? null : value;
}

function toPaymentMethod(method: string | null | undefined): PaymentMethod {
  if (method === "card") return "card";
  if (method === "cash") return "cash";
  return "upi";
}

function mapOrder(row: OrderRow): Order {
  const customer = first(row.customers);
  const captured = (row.payments ?? []).find((payment) => payment.status === "captured");
  const items: OrderItem[] = (row.order_items ?? []).map((item) => ({
    itemId: item.item_id ?? "",
    nameSnapshot: item.name_snapshot,
    unitPricePaise: item.unit_price_paise,
    quantity: item.quantity,
    isFreeReward: item.is_free_reward,
    countsForLoyalty: item.counts_for_loyalty,
  }));

  return {
    id: row.id,
    outletId: row.outlet_id,
    businessId: row.business_id,
    customerId: row.customer_id,
    customerName: customer?.name ?? "Guest",
    customerPhone: customer?.phone ?? "",
    orderDate: row.order_date,
    tokenNumber: row.token_number ?? 0,
    status: row.status,
    subtotalPaise: row.subtotal_paise,
    discountPaise: row.discount_paise,
    totalPaise: row.total_paise,
    paymentMethod: toPaymentMethod(captured?.method),
    paidAt: row.paid_at,
    createdAt: row.created_at,
    items,
    stampsEarned: row.stamps_earned ?? 0,
  };
}

function mapGetOrder(data: GetOrderResponse, paymentMethod: PaymentMethod = "upi"): Order {
  return {
    id: data.id,
    outletId: data.outletId,
    businessId: data.businessId,
    customerId: data.customerId ?? "",
    customerName: "",
    customerPhone: data.customerPhone ?? "",
    orderDate: data.orderDate,
    tokenNumber: data.tokenNumber ?? 0,
    status: data.status,
    subtotalPaise: data.subtotalPaise,
    discountPaise: data.discountPaise,
    totalPaise: data.totalPaise,
    paymentMethod,
    paidAt: data.paidAt,
    createdAt: data.createdAt,
    items: data.items.map((item) => ({
      itemId: item.itemId ?? "",
      nameSnapshot: item.nameSnapshot,
      unitPricePaise: item.unitPricePaise,
      quantity: item.quantity,
      isFreeReward: item.isFreeReward,
      countsForLoyalty: item.countsForLoyalty,
    })),
    stampsEarned: data.stampsEarned ?? 0,
    businessName: data.businessName ?? undefined,
    outletName: data.outletName ?? undefined,
  };
}

export const orderService = {
  /**
   * Checkout: the server rebuilds prices, creates the order and (unless the
   * order is free) a Razorpay order. The returned order is in pending_payment
   * until the verified webhook marks it paid.
   */
  async createOrder(input: CreateOrderInput): Promise<CreateOrderResult> {
    if (!input.cart.length) throw new Error("Your cart is empty.");

    const result = await invokeFunction<{
      orderId: string;
      razorpayOrderId: string | null;
      razorpayKeyId: string | null;
      totalPaise: number;
    }>("create-order", {
      outletSlug: input.outletSlug ?? activeOutletSlug(),
      name: input.customerName.trim(),
      phone: input.customerPhone,
      items: input.cart.map((line) => ({ itemId: line.itemId, quantity: line.quantity })),
      rewardId: input.redeemRewardId ?? null,
      freeItemId: input.freeItemId ?? null,
      otpToken: input.otpToken ?? null,
    });

    const order = await orderService.getOrder(result.orderId);
    return {
      ...order,
      totalPaise: result.totalPaise,
      razorpayOrderId: result.razorpayOrderId,
      razorpayKeyId: result.razorpayKeyId,
    };
  },

  /** Poll-friendly read used by the customer status page. */
  async getOrder(id: string): Promise<Order> {
    const data = await invokeFunction<GetOrderResponse>("get-order", { orderId: id });
    return mapGetOrder(data);
  },

  async listOrders(filters: OrderFilters = {}): Promise<Order[]> {
    const businessId = filters.businessId ?? activeBusinessId();
    let query = supabase
      .from("orders")
      .select(ORDER_SELECT)
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(300);

    if (filters.outletId) query = query.eq("outlet_id", filters.outletId);
    if (filters.date) query = query.eq("order_date", filters.date);
    if (filters.status && filters.status !== "all") query = query.eq("status", filters.status);

    const { data, error } = await query;
    throwIfError(error);
    let rows = (data ?? []).map((row) => mapOrder(row as OrderRow));

    if (filters.search) {
      const term = filters.search.trim().toLowerCase();
      rows = rows.filter(
        (order) =>
          order.customerPhone.includes(term) ||
          String(order.tokenNumber).includes(term) ||
          order.id.toLowerCase().includes(term),
      );
    }
    return rows;
  },

  /** Kitchen board: paid / preparing / ready orders for one outlet today. */
  async listKitchenOrders(outletId: string): Promise<Order[]> {
    const { data, error } = await supabase
      .from("orders")
      .select(ORDER_SELECT)
      .eq("outlet_id", outletId)
      .eq("order_date", indiaToday())
      .in("status", KITCHEN_STATUSES)
      .order("paid_at", { ascending: true })
      .limit(200);
    throwIfError(error);
    return (data ?? []).map((row) => mapOrder(row as OrderRow));
  },

  async updateStatus(id: string, status: OrderStatus): Promise<Order> {
    const { error } = await supabase.rpc("update_order_status", { p_order: id, p_new: status });
    throwIfError(error);
    return orderService.getOrder(id);
  },

  async cancelOrder(id: string): Promise<Order> {
    const { error } = await supabase.rpc("cancel_order", { p_order: id });
    throwIfError(error);
    return orderService.getOrder(id);
  },

  async refundOrder(id: string): Promise<Order> {
    await invokeFunction("refund-order", { orderId: id });
    return orderService.getOrder(id);
  },

  /** Demo orders cannot exist once payments are real. */
  async simulateOrder(_outletId: string): Promise<Order> {
    throw new Error("Demo orders are disabled. Place a real order from the customer menu.");
  },
};

import { z } from "npm:zod@3";
import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { isRateLimited } from "../_shared/rateLimit.ts";
import { zodErrorCode } from "../_shared/schemas.ts";

// Public function (§15.1): the customer status page polls this every 5 seconds.
// The order id is an unguessable uuid, so it doubles as the access key.
const bodySchema = z.object({ orderId: z.string().uuid("invalid_input") });

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const cors = corsHeaders(req.headers.get("origin"));

  if (req.method !== "POST") {
    return jsonError("method_not_allowed", "Use POST.", cors);
  }

  try {
    const supabase = adminClient();
    if (await isRateLimited(supabase, req, "get-order", 60, 60)) {
      return jsonError("rate_limited", "Too many requests. Please wait a moment.", cors);
    }

    let payload: unknown;
    try {
      payload = await req.json();
    } catch {
      return jsonError("invalid_input", "Request body must be JSON.", cors);
    }
    const parsed = bodySchema.safeParse(payload);
    if (!parsed.success) {
      return jsonError(zodErrorCode(parsed.error), "A valid orderId is required.", cors);
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select(
        "id, status, token_number, subtotal_paise, discount_paise, total_paise, order_date, created_at, paid_at, stamps_earned, business_id, outlet_id, customer_id, customers(phone), businesses(name), outlets(name, slug)",
      )
      .eq("id", parsed.data.orderId)
      .maybeSingle();
    if (orderError) return jsonError("server_error", orderError.message, cors);
    if (!order) return jsonError("order_not_found", "We couldn't find that order.", cors);

    const [itemsRes, rewardsRes] = await Promise.all([
      supabase
        .from("order_items")
        .select("item_id, name_snapshot, unit_price_paise, quantity, is_free_reward, counts_for_loyalty")
        .eq("order_id", order.id),
      supabase
        .from("loyalty_rewards")
        .select("id, expires_at, status")
        .eq("source_order_id", order.id),
    ]);
    const firstError = itemsRes.error ?? rewardsRes.error;
    if (firstError) return jsonError("server_error", firstError.message, cors);

    const items = (itemsRes.data ?? []).map((item) => ({
      itemId: item.item_id,
      nameSnapshot: item.name_snapshot,
      unitPricePaise: item.unit_price_paise,
      quantity: item.quantity,
      isFreeReward: item.is_free_reward,
      countsForLoyalty: item.counts_for_loyalty,
    }));

    const rewards = rewardsRes.data ?? [];
    const customer = Array.isArray(order.customers) ? order.customers[0] : order.customers;
    const business = Array.isArray(order.businesses) ? order.businesses[0] : order.businesses;
    const outlet = Array.isArray(order.outlets) ? order.outlets[0] : order.outlets;

    return json(
      {
        id: order.id,
        status: order.status,
        tokenNumber: order.token_number,
        subtotalPaise: order.subtotal_paise,
        discountPaise: order.discount_paise,
        totalPaise: order.total_paise,
        orderDate: order.order_date,
        createdAt: order.created_at,
        paidAt: order.paid_at,
        businessId: order.business_id,
        businessName: business?.name ?? null,
        outletId: order.outlet_id,
        outletName: outlet?.name ?? null,
        outletSlug: outlet?.slug ?? null,
        customerId: order.customer_id,
        customerPhone: customer?.phone ?? null,
        items,
        stampsEarned: order.stamps_earned ?? 0,
        rewardEarned: rewards.length > 0,
        rewardExpiresAt: rewards[0]?.expires_at ?? null,
      },
      200,
      cors,
    );
  } catch (error) {
    console.error("get-order_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

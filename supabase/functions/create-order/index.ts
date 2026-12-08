import { z } from "npm:zod@3";
import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { isRateLimited } from "../_shared/rateLimit.ts";
import { loadOutletContext } from "../_shared/outlet.ts";
import { itemsSchema, outletSlugSchema, phoneSchema, zodErrorCode } from "../_shared/schemas.ts";
import { createRazorpayOrder, loadRazorpayKeys } from "../_shared/razorpay.ts";

// Public function (§15.1, §15.2): turns a cart into a pending order and, when
// there is something to pay, a Razorpay order. Every price is read from the
// database; the browser never sends money.
const bodySchema = z.object({
  outletSlug: outletSlugSchema,
  name: z.string().trim().max(60, "invalid_input").optional().default(""),
  phone: phoneSchema,
  items: itemsSchema,
  rewardId: z.string().uuid("invalid_input").nullish(),
  freeItemId: z.string().uuid("invalid_input").nullish(),
  otpToken: z.string().max(12, "invalid_input").nullish(),
});

interface CartItemRow {
  id: string;
  name: string;
  price_paise: number;
  counts_for_loyalty: boolean;
  reward_eligible: boolean;
  is_active: boolean;
  business_id: string;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Verifies and consumes an OTP from otp_codes (only when the business turned
// require_otp_on_redeem on). Codes are stored as a SHA-256 hash.
async function verifyOtp(
  supabase: ReturnType<typeof adminClient>,
  businessId: string,
  phone: string,
  token: string,
): Promise<boolean> {
  const { data: row } = await supabase
    .from("otp_codes")
    .select("id, code_hash, attempts")
    .eq("business_id", businessId)
    .eq("phone", phone)
    .is("verified_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!row || row.attempts >= 5) return false;

  const hash = await sha256Hex(token);
  if (hash !== row.code_hash) {
    await supabase.from("otp_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id);
    return false;
  }
  await supabase.from("otp_codes").update({ verified_at: new Date().toISOString() }).eq("id", row.id);
  return true;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const cors = corsHeaders(req.headers.get("origin"));

  if (req.method !== "POST") {
    return jsonError("method_not_allowed", "Use POST.", cors);
  }

  const supabase = adminClient();

  try {
    if (await isRateLimited(supabase, req, "create-order")) {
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
      return jsonError(zodErrorCode(parsed.error), "A valid outletSlug, name, phone and items are required.", cors);
    }
    const { outletSlug, name, phone, items, rewardId, freeItemId, otpToken } = parsed.data;

    // --- 2. resolve the outlet and reject when it is not taking orders ------
    const loaded = await loadOutletContext(supabase, outletSlug);
    if (!loaded.ok) return jsonError(loaded.code, loaded.message, cors);
    const { ctx } = loaded;
    if (!ctx.isOpen) {
      return jsonError("outlet_closed", "This outlet isn't accepting orders right now.", cors);
    }

    // --- 4. load the items and their availability for today ----------------
    const ids = items.map((line) => line.itemId);
    const [itemsRes, availRes] = await Promise.all([
      supabase
        .from("menu_items")
        .select("id, name, price_paise, counts_for_loyalty, reward_eligible, is_active, business_id")
        .in("id", ids),
      supabase
        .from("daily_availability")
        .select("item_id, is_available, is_sold_out")
        .eq("outlet_id", ctx.outlet.id)
        .eq("date", ctx.today)
        .in("item_id", ids),
    ]);
    const firstError = itemsRes.error ?? availRes.error;
    if (firstError) return jsonError("server_error", firstError.message, cors);

    const byId = new Map((itemsRes.data ?? []).map((item) => [item.id, item as CartItemRow]));
    const availById = new Map((availRes.data ?? []).map((row) => [row.item_id, row]));

    const unavailable: string[] = [];
    for (const line of items) {
      const item = byId.get(line.itemId);
      const avail = availById.get(line.itemId);
      if (
        !item || item.business_id !== ctx.business.id || !item.is_active ||
        !avail || !avail.is_available || avail.is_sold_out
      ) {
        unavailable.push(item?.name ?? "Unknown item");
      }
    }
    if (unavailable.length > 0) {
      return jsonError("item_unavailable", `Not available right now: ${unavailable.join(", ")}.`, cors);
    }

    // --- 5. money from the database, never from the request ----------------
    let subtotalPaise = 0;
    for (const line of items) {
      subtotalPaise += byId.get(line.itemId)!.price_paise * line.quantity;
    }

    // --- 6. reward: ownership, scope and OTP -------------------------------
    let discountPaise = 0;
    let freeLineItemId: string | null = null;
    if (rewardId) {
      const { data: customerRow } = await supabase
        .from("customers")
        .select("id")
        .eq("business_id", ctx.business.id)
        .eq("phone", phone)
        .maybeSingle();

      const { data: reward } = await supabase
        .from("loyalty_rewards")
        .select("id, status, expires_at")
        .eq("id", rewardId)
        .eq("business_id", ctx.business.id)
        .eq("customer_id", customerRow?.id ?? "00000000-0000-0000-0000-000000000000")
        .maybeSingle();
      const expired = reward?.expires_at ? new Date(reward.expires_at).getTime() < Date.now() : false;
      if (!reward || reward.status !== "available" || expired) {
        return jsonError("reward_invalid", "That reward is no longer available.", cors);
      }
      if (!freeItemId || !items.some((line) => line.itemId === freeItemId)) {
        return jsonError("reward_invalid", "The free item must be in the cart.", cors);
      }

      const freeItem = byId.get(freeItemId)!;
      const scope = ctx.settings?.loyalty_reward_scope ?? "any_loyalty_item";
      const cheapestLoyalty = items
        .map((line) => byId.get(line.itemId)!)
        .filter((item) => item.counts_for_loyalty)
        .sort((a, b) => a.price_paise - b.price_paise)[0];
      const allowedByScope =
        scope === "selected_items"
          ? freeItem.reward_eligible
          : scope === "cheapest_only"
            ? cheapestLoyalty?.id === freeItem.id
            : freeItem.counts_for_loyalty;
      if (!allowedByScope) {
        return jsonError("reward_invalid", "That item cannot be the free reward.", cors);
      }

      if (ctx.settings?.require_otp_on_redeem) {
        if (!otpToken) return jsonError("otp_required", "Enter the code we sent to your phone.", cors);
        if (!(await verifyOtp(supabase, ctx.business.id, phone, otpToken))) {
          return jsonError("otp_invalid", "That code is not correct or has expired.", cors);
        }
      }

      discountPaise = freeItem.price_paise;
      freeLineItemId = freeItemId;
    }

    const totalPaise = Math.max(0, subtotalPaise - discountPaise);

    // --- 8. do not create an order we cannot charge ------------------------
    // Razorpay needs at least 100 paise; free orders skip it entirely.
    if (totalPaise > 0 && totalPaise < 100) {
      return jsonError("amount_too_small", "This total is too small to pay online.", cors);
    }
    const keys = totalPaise > 0 ? await loadRazorpayKeys(supabase, ctx.business.id) : null;
    if (totalPaise > 0 && !keys) {
      return jsonError("payment_not_configured", "This outlet has not set up payments yet.", cors);
    }

    // --- 3. upsert the customer on (business_id, phone) --------------------
    const customerPayload: Record<string, unknown> = { business_id: ctx.business.id, phone };
    if (name) customerPayload.name = name;
    const { data: customer, error: customerError } = await supabase
      .from("customers")
      .upsert(customerPayload, { onConflict: "business_id,phone" })
      .select("id")
      .single();
    if (customerError || !customer) {
      return jsonError("server_error", customerError?.message ?? "customer_upsert_failed", cors);
    }

    // --- 7. order + items + reward reservation, in one transaction ---------
    const orderItems = items.flatMap((line) => {
      const item = byId.get(line.itemId)!;
      const rows: Record<string, unknown>[] = [];
      if (freeLineItemId === line.itemId) {
        rows.push({
          item_id: item.id, name: item.name, unit_price: item.price_paise,
          quantity: 1, is_free: true, counts: item.counts_for_loyalty,
        });
        if (line.quantity > 1) {
          rows.push({
            item_id: item.id, name: item.name, unit_price: item.price_paise,
            quantity: line.quantity - 1, is_free: false, counts: item.counts_for_loyalty,
          });
        }
      } else {
        rows.push({
          item_id: item.id, name: item.name, unit_price: item.price_paise,
          quantity: line.quantity, is_free: false, counts: item.counts_for_loyalty,
        });
      }
      return rows;
    });

    const { data: orderId, error: createError } = await supabase.rpc("create_pending_order", {
      p_business: ctx.business.id,
      p_outlet: ctx.outlet.id,
      p_customer: customer.id,
      p_subtotal: subtotalPaise,
      p_discount: discountPaise,
      p_total: totalPaise,
      p_reward: rewardId ?? null,
      p_items: orderItems,
    });
    if (createError) {
      if (createError.message.includes("reward_invalid")) {
        return jsonError("reward_invalid", "That reward is no longer available.", cors);
      }
      console.error("create_pending_order_error", createError.message);
      return jsonError("server_error", "We couldn't create your order.", cors);
    }

    // --- 8/9. Razorpay order, or immediately paid when the total is 0 ------
    let razorpayOrderId: string | null = null;
    if (totalPaise > 0 && keys) {
      const rzp = await createRazorpayOrder(keys, totalPaise, orderId);
      if (!rzp.ok || !rzp.data) {
        // Undo the pending order and free the reward we reserved.
        await supabase.from("orders").delete().eq("id", orderId);
        await supabase.from("loyalty_rewards")
          .update({ status: "available", reserved_order_id: null })
          .eq("reserved_order_id", orderId);
        return jsonError("server_error", "We couldn't reach the payment gateway. Please try again.", cors);
      }
      razorpayOrderId = rzp.data.id;
      await supabase.from("orders").update({ razorpay_order_id: razorpayOrderId }).eq("id", orderId);
    } else {
      const { error: paidError } = await supabase.rpc("mark_order_paid_free", { p_order_id: orderId });
      if (paidError) {
        console.error("mark_order_paid_free_error", paidError.message);
        return jsonError("server_error", "We couldn't confirm your order.", cors);
      }
    }

    // --- 10. everything the checkout needs --------------------------------
    return json(
      {
        orderId,
        razorpayOrderId,
        razorpayKeyId: keys?.keyId ?? null,
        totalPaise,
      },
      200,
      cors,
    );
  } catch (error) {
    console.error("create-order_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

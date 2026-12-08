import { z } from "npm:zod@3";
import { createClient } from "npm:@supabase/supabase-js@2";
import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { loadRazorpayKeys, refundPayment } from "../_shared/razorpay.ts";

// Staff function (§15.3): the owner refunds a paid order. The caller is checked
// through their own JWT (RLS helpers), then the writes and the Razorpay call run
// with the service role.
const bodySchema = z.object({ orderId: z.string().uuid("invalid_input") });

const REFUNDABLE = ["paid", "preparing", "ready", "collected", "cancelled"];

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const cors = corsHeaders(req.headers.get("origin"));

  if (req.method !== "POST") {
    return jsonError("method_not_allowed", "Use POST.", cors);
  }

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const authHeader = req.headers.get("authorization") ?? "";
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData } = await userClient.auth.getUser();
    if (!userData.user) {
      return jsonError("not_authorised", "Please sign in again.", cors, 401);
    }
    const { data: role } = await userClient.rpc("current_app_role");
    const { data: businessId } = await userClient.rpc("current_business_id");
    if (role !== "owner" || !businessId) {
      return jsonError("not_authorised", "Only the owner can refund an order.", cors);
    }

    let payload: unknown;
    try {
      payload = await req.json();
    } catch {
      return jsonError("invalid_input", "Request body must be JSON.", cors);
    }
    const parsed = bodySchema.safeParse(payload);
    if (!parsed.success) {
      return jsonError("invalid_input", "A valid orderId is required.", cors);
    }
    const orderId = parsed.data.orderId;

    // From here on the service role does the work, scoped to this business.
    const supabase = adminClient();
    const { data: order } = await supabase
      .from("orders")
      .select("id, status, business_id")
      .eq("id", orderId)
      .maybeSingle();
    if (!order) return jsonError("order_not_found", "We couldn't find that order.", cors);
    if (order.business_id !== businessId) {
      return jsonError("not_authorised", "That order belongs to another business.", cors);
    }
    if (order.status === "refunded") {
      return json({ orderId: order.id, status: "refunded" }, 200, cors);
    }
    if (!REFUNDABLE.includes(order.status)) {
      return jsonError("nothing_to_refund", "This order has no payment to refund.", cors);
    }

    const { data: payment } = await supabase
      .from("payments")
      .select("id, razorpay_payment_id")
      .eq("order_id", order.id)
      .eq("status", "captured")
      .maybeSingle();
    if (!payment?.razorpay_payment_id) {
      return jsonError("nothing_to_refund", "This order has no captured payment.", cors);
    }

    const keys = await loadRazorpayKeys(supabase, order.business_id);
    if (!keys) {
      return jsonError("payment_not_configured", "Razorpay keys are not set up for this business.", cors);
    }

    const refund = await refundPayment(keys, payment.razorpay_payment_id);
    if (!refund.ok) {
      console.error("refund_api_error", refund.status, refund.message);
      return jsonError("refund_failed", refund.message ?? "The refund could not be processed.", cors);
    }

    await supabase.from("payments")
      .update({ status: "refunded", refunded_at: new Date().toISOString() })
      .eq("id", payment.id);
    await supabase.from("orders").update({ status: "refunded" }).eq("id", order.id);

    return json({ orderId: order.id, status: "refunded" }, 200, cors);
  } catch (error) {
    console.error("refund-order_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

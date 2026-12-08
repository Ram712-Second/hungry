import { adminClient } from "../_shared/supabase.ts";
import { json } from "../_shared/http.ts";
import { fetchOrderPayments, loadRazorpayKeys, refundPayment } from "../_shared/razorpay.ts";

// reconcile-payments (§16 safety net): runs on a schedule and, for orders that
// are still pending_payment more than 2 minutes after they were created, asks
// Razorpay whether they were actually paid. If a webhook was lost this marks
// the order paid; anything else is left for cancel_stale_orders.
//
// Called by pg_cron (migration 014) with the service role key, so it is not a
// public endpoint.

const STALE_AFTER_MS = 2 * 60 * 1000;
const BATCH = 50;

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("method not allowed", { status: 405 });
  }

  const auth = req.headers.get("authorization") ?? "";
  const cronHeader = req.headers.get("x-cron-secret") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const cronSecret = Deno.env.get("CRON_SECRET") ?? "";
  const authorised =
    (serviceKey && auth === `Bearer ${serviceKey}`) || (cronSecret && cronHeader === cronSecret);
  if (!authorised) {
    return new Response("unauthorised", { status: 401 });
  }

  const supabase = adminClient();
  const cutoff = new Date(Date.now() - STALE_AFTER_MS).toISOString();

  const { data: orders, error } = await supabase
    .from("orders")
    .select("id, business_id, razorpay_order_id, total_paise, status")
    .in("status", ["pending_payment", "cancelled"])
    .not("razorpay_order_id", "is", null)
    .lt("created_at", cutoff)
    .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
    .limit(BATCH);
  if (error) {
    console.error("reconcile_query_error", error.message);
    return json({ error: "query_failed" }, 500);
  }

  let checked = 0;
  let markedPaid = 0;

  for (const order of orders ?? []) {
    const keys = await loadRazorpayKeys(supabase, order.business_id);
    if (!keys) continue;
    checked += 1;

    const payments = await fetchOrderPayments(keys, order.razorpay_order_id!);
    if (!payments.ok || !payments.data) {
      console.error("reconcile_razorpay_error", order.razorpay_order_id, payments.message);
      continue;
    }
    const captured = payments.data.items.find((p) => p.status === "captured");
    if (!captured) continue;

    if (captured.amount !== order.total_paise) {
      console.error("reconcile_amount_mismatch", order.id, captured.amount, order.total_paise);
      continue;
    }

    // The customer paid after the timeout cancelled the order: refund instead
    // of reviving a cancelled order (same rule as the webhook).
    if (order.status === "cancelled") {
      const refund = await refundPayment(keys, captured.id);
      if (!refund.ok) {
        console.error("reconcile_refund_error", order.id, refund.message);
        continue;
      }
      await supabase.from("payments").upsert(
        {
          order_id: order.id,
          business_id: order.business_id,
          razorpay_order_id: order.razorpay_order_id,
          razorpay_payment_id: captured.id,
          amount_paise: captured.amount,
          status: "refunded",
          method: captured.method ?? null,
          captured_at: new Date().toISOString(),
          refunded_at: new Date().toISOString(),
        },
        { onConflict: "razorpay_payment_id" },
      );
      await supabase.from("orders").update({ status: "refunded" }).eq("id", order.id);
      continue;
    }

    const { error: markError } = await supabase.rpc("mark_order_paid", {
      p_razorpay_order_id: order.razorpay_order_id,
      p_payment_id: captured.id,
      p_amount: captured.amount,
      p_method: captured.method ?? null,
    });
    if (markError) {
      console.error("reconcile_mark_error", order.id, markError.message);
      continue;
    }
    markedPaid += 1;
  }

  return json({ checked, markedPaid, candidates: orders?.length ?? 0 });
});

import { adminClient } from "../_shared/supabase.ts";
import {
  loadRazorpayKeys,
  loadWebhookSecret,
  refundPayment,
  verifyWebhookSignature,
} from "../_shared/razorpay.ts";

// Razorpay webhook (§16): the only place an order becomes paid. The business is
// chosen with ?b=BUSINESS_ID, the raw body is signed with that business's
// webhook secret, and each event id is stored so repeats are ignored.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Supabase = ReturnType<typeof adminClient>;

function reply(status: number, message = ""): Response {
  return new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
}

interface RazorpayEntity {
  id?: string;
  order_id?: string;
  payment_id?: string;
  amount?: number;
  method?: string | null;
  error_description?: string;
}

interface RazorpayEvent {
  event?: string;
  payload?: Record<string, { entity?: RazorpayEntity }>;
}

// A temporary error asks Razorpay to retry (we drop the event row so the retry
// can run again). Everything else is recorded and acknowledged.
class TemporaryError extends Error {}

async function handlePaymentCaptured(supabase: Supabase, businessId: string, entity: RazorpayEntity) {
  const razorpayOrderId = entity.order_id ?? "";
  const paymentId = entity.id ?? "";
  const amount = entity.amount ?? 0;

  if (!razorpayOrderId || !paymentId) return;

  const { data: order } = await supabase
    .from("orders")
    .select("id, status, total_paise")
    .eq("razorpay_order_id", razorpayOrderId)
    .maybeSingle();
  if (!order) throw new Error("order_not_found"); // unknown order: record, do not retry

  // Paid after the timeout cancelled the order: refund it automatically.
  if (order.status === "cancelled") {
    const keys = await loadRazorpayKeys(supabase, businessId);
    if (keys) {
      const refund = await refundPayment(keys, paymentId);
      if (!refund.ok) throw new TemporaryError(`refund_failed:${refund.message}`);
    }
    await supabase.from("payments").upsert(
      {
        order_id: order.id, business_id: businessId, razorpay_order_id: razorpayOrderId,
        razorpay_payment_id: paymentId, amount_paise: amount, status: "refunded",
        method: entity.method ?? null, captured_at: new Date().toISOString(),
        refunded_at: new Date().toISOString(),
      },
      { onConflict: "razorpay_payment_id" },
    );
    await supabase.from("orders").update({ status: "refunded" }).eq("id", order.id);
    return;
  }

  const { error } = await supabase.rpc("mark_order_paid", {
    p_razorpay_order_id: razorpayOrderId,
    p_payment_id: paymentId,
    p_amount: amount,
    p_method: entity.method ?? null,
  });
  if (error) {
    // amount_mismatch is a real problem, not something a retry will fix.
    if (error.message.includes("amount_mismatch")) throw new Error("amount_mismatch");
    throw new TemporaryError(error.message);
  }
}

async function handlePaymentFailed(supabase: Supabase, businessId: string, entity: RazorpayEntity) {
  const razorpayOrderId = entity.order_id ?? "";
  const paymentId = entity.id ?? "";
  if (!razorpayOrderId || !paymentId) return;

  const { data: order } = await supabase
    .from("orders")
    .select("id")
    .eq("razorpay_order_id", razorpayOrderId)
    .maybeSingle();
  if (!order) return;

  // Order stays pending so the customer can retry until the timeout.
  await supabase.from("payments").upsert(
    {
      order_id: order.id, business_id: businessId, razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: paymentId, amount_paise: entity.amount ?? 0, status: "failed",
      failure_reason: entity.error_description ?? null,
    },
    { onConflict: "razorpay_payment_id" },
  );
}

async function handleRefundProcessed(supabase: Supabase, entity: RazorpayEntity) {
  const paymentId = entity.payment_id ?? "";
  if (!paymentId) return;

  const { data: payment } = await supabase
    .from("payments")
    .select("id, order_id")
    .eq("razorpay_payment_id", paymentId)
    .maybeSingle();
  if (!payment) return;

  await supabase.from("payments")
    .update({ status: "refunded", refunded_at: new Date().toISOString() })
    .eq("id", payment.id);
  await supabase.from("orders").update({ status: "refunded" }).eq("id", payment.order_id);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405, "method not allowed");

  const businessId = new URL(req.url).searchParams.get("b") ?? "";
  if (!UUID_RE.test(businessId)) return reply(400, "unknown business");

  const raw = await req.text();
  const supabase = adminClient();

  const secret = await loadWebhookSecret(supabase, businessId);
  if (!secret) return reply(400, "webhook secret not configured");

  const valid = await verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature"), secret);
  if (!valid) return reply(400, "invalid signature");

  let event: RazorpayEvent;
  try {
    event = JSON.parse(raw) as RazorpayEvent;
  } catch {
    return reply(400, "invalid payload");
  }

  const eventType = event.event ?? "unknown";
  const eventId = req.headers.get("x-razorpay-event-id") ?? `unknown-${crypto.randomUUID()}`;

  const { error: insertError } = await supabase.from("webhook_events").insert({
    event_id: eventId, event_type: eventType, business_id: businessId, payload: event,
  });
  if (insertError) {
    if (insertError.code === "23505") return reply(200, "duplicate"); // already handled
    console.error("webhook_events_insert_error", insertError.message);
    return reply(500, "temporary error");
  }

  try {
    const entity = event.payload?.payment?.entity ?? event.payload?.refund?.entity;
    if (eventType === "payment.captured" && entity) {
      await handlePaymentCaptured(supabase, businessId, entity);
    } else if (eventType === "payment.failed" && entity) {
      await handlePaymentFailed(supabase, businessId, entity);
    } else if (eventType === "refund.processed" && entity) {
      await handleRefundProcessed(supabase, entity);
    }
    await supabase.from("webhook_events")
      .update({ processed_at: new Date().toISOString() })
      .eq("event_id", eventId);
    return reply(200, "ok");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (error instanceof TemporaryError) {
      // Drop the row so Razorpay's retry can process this event again.
      await supabase.from("webhook_events").delete().eq("event_id", eventId);
      console.error("webhook_temporary_error", message);
      return reply(500, "temporary error");
    }
    await supabase.from("webhook_events").update({ error: message }).eq("event_id", eventId);
    console.error("webhook_error", message);
    return reply(200, "recorded");
  }
});

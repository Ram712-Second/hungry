import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

// Razorpay REST helpers for the payment Edge Functions (backend spec §15.2, §16).
// Each business uses its own Razorpay account: the public key id lives in
// business_secrets and the key secret / webhook secret live in Vault, read
// through get_vault_secret() (migration 013).

const RAZORPAY_BASE = "https://api.razorpay.com/v1";

export interface RazorpayKeys {
  keyId: string;
  keySecret: string;
}

export interface RazorpayResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  message: string | null;
}

async function request<T>(
  keys: RazorpayKeys,
  method: string,
  path: string,
  body?: unknown,
): Promise<RazorpayResult<T>> {
  const res = await fetch(`${RAZORPAY_BASE}${path}`, {
    method,
    headers: {
      authorization: `Basic ${btoa(`${keys.keyId}:${keys.keySecret}`)}`,
      "content-type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data: T | null = null;
  let message: string | null = null;
  try {
    const parsed = await res.json();
    if (res.ok) data = parsed as T;
    else message = (parsed as { error?: { description?: string } })?.error?.description ?? "razorpay_error";
  } catch {
    message = "razorpay_unreadable_response";
  }
  return { ok: res.ok, status: res.status, data, message };
}

/** Reads the business's Razorpay keys from business_secrets + Vault. */
export async function loadRazorpayKeys(
  supabase: SupabaseClient,
  businessId: string,
): Promise<RazorpayKeys | null> {
  const { data: row } = await supabase
    .from("business_secrets")
    .select("razorpay_key_id, razorpay_key_secret_vault_id")
    .eq("business_id", businessId)
    .maybeSingle();
  if (!row?.razorpay_key_id || !row.razorpay_key_secret_vault_id) return null;

  const { data: secret } = await supabase.rpc("get_vault_secret", {
    p_id: row.razorpay_key_secret_vault_id,
  });
  if (!secret) return null;
  return { keyId: row.razorpay_key_id, keySecret: secret as string };
}

/** Reads the business's Razorpay webhook secret from Vault. */
export async function loadWebhookSecret(
  supabase: SupabaseClient,
  businessId: string,
): Promise<string | null> {
  const { data: row } = await supabase
    .from("business_secrets")
    .select("razorpay_webhook_secret_vault_id")
    .eq("business_id", businessId)
    .maybeSingle();
  if (!row?.razorpay_webhook_secret_vault_id) return null;

  const { data: secret } = await supabase.rpc("get_vault_secret", {
    p_id: row.razorpay_webhook_secret_vault_id,
  });
  return (secret as string) ?? null;
}

export interface RazorpayOrder {
  id: string;
  amount: number;
  status: string;
}

/** Harmless authenticated call used to check that a business's keys work. */
export function razorpayPing(keys: RazorpayKeys): Promise<RazorpayResult<{ count?: number }>> {
  return request<{ count?: number }>(keys, "GET", "/orders?count=1");
}

/** Creates a Razorpay order. Amount is in paise; the minimum is 100. */
export function createRazorpayOrder(
  keys: RazorpayKeys,
  amountPaise: number,
  receipt: string,
): Promise<RazorpayResult<RazorpayOrder>> {
  return request<RazorpayOrder>(keys, "POST", "/orders", {
    amount: amountPaise,
    currency: "INR",
    receipt,
  });
}

export interface RazorpayPayment {
  id: string;
  order_id: string;
  amount: number;
  status: string;
  method: string | null;
}

/** All payments Razorpay holds for one order (used by reconcile-payments). */
export function fetchOrderPayments(
  keys: RazorpayKeys,
  razorpayOrderId: string,
): Promise<RazorpayResult<{ items: RazorpayPayment[] }>> {
  return request<{ items: RazorpayPayment[] }>(keys, "GET", `/orders/${razorpayOrderId}/payments`);
}

export interface RazorpayRefund {
  id: string;
  payment_id: string;
  amount: number;
  status: string;
}

/** Full refund of a captured payment (amount omitted refunds the whole amount). */
export function refundPayment(
  keys: RazorpayKeys,
  paymentId: string,
): Promise<RazorpayResult<RazorpayRefund>> {
  return request<RazorpayRefund>(keys, "POST", `/payments/${paymentId}/refund`, {});
}

// ---------------------------------------------------------------- signature

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Verifies the x-razorpay-signature header against the raw request body. */
export async function verifyWebhookSignature(
  rawBody: string,
  signature: string | null,
  secret: string,
): Promise<boolean> {
  if (!signature) return false;
  const expected = await hmacSha256Hex(secret, rawBody);
  return timingSafeEqual(expected, signature);
}

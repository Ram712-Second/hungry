import { supabase } from "@/lib/supabase";

/**
 * Shared helpers for talking to the real backend (section 20).
 *
 * Edge Functions reply with `{ error: { code, message } }`; supabase-js reply
 * with a `PostgrestError`. Both are turned into a plain Error whose message the
 * pages already know how to show via `errorMessage()`.
 */

const FRIENDLY: Record<string, string> = {
  invalid_input: "Please check the details and try again.",
  invalid_phone: "Enter a valid 10 digit mobile number.",
  invalid_outlet_slug: "This outlet link doesn't look right.",
  outlet_not_found: "We couldn't find this outlet. Please rescan the QR code.",
  outlet_closed: "This outlet isn't accepting orders right now.",
  item_unavailable: "One of your items just sold out. Please review your cart.",
  reward_invalid: "That reward is no longer available.",
  amount_too_small: "This total is too small to pay online.",
  amount_mismatch: "The paid amount didn't match the order.",
  payment_not_configured: "This business hasn't set up payments yet.",
  otp_required: "Enter the code we sent to your phone.",
  otp_invalid: "That code is not correct or has expired.",
  otp_unavailable: "Phone verification isn't set up for this outlet yet.",
  sms_failed: "We couldn't send the code. Please try again.",
  rate_limited: "Too many requests. Please wait a moment and try again.",
  not_authorised: "You don't have permission to do that.",
  invalid_keys: "Razorpay rejected these keys. Check the key id and secret.",
  slug_taken: "That link is already taken. Try another.",
  email_in_use: "There's already an account with that email.",
  order_not_found: "We couldn't find that order.",
  server_error: "Something went wrong on our side. Please try again.",
};

/** Calls an Edge Function and unwraps the `{ error: { message } }` shape. */
export async function invokeFunction<T>(
  name: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) throw new Error(await readFunctionError(error));
  return data as T;
}

async function readFunctionError(error: unknown): Promise<string> {
  const response = (error as { context?: Response }).context;
  if (response && typeof response.clone === "function") {
    try {
      const payload = (await response.clone().json()) as {
        error?: { code?: string; message?: string } | string;
        message?: string;
      };
      if (payload.error && typeof payload.error === "object" && payload.error.message) {
        return FRIENDLY[payload.error.code ?? ""] ?? payload.error.message;
      }
      if (typeof payload.error === "string") {
        return FRIENDLY[payload.error] ?? payload.error;
      }
      if (payload.message) return payload.message;
    } catch {
      /* body was not JSON — fall through */
    }
  }
  return friendlyError(error);
}

/** Turns anything thrown by supabase-js into a plain Error. */
export function friendlyError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return FRIENDLY[message] ?? message;
}

/** Throws when a supabase-js call returned an error. */
export function throwIfError(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

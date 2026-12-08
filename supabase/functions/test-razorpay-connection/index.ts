import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { authenticate } from "../_shared/auth.ts";
import { loadRazorpayKeys, razorpayPing } from "../_shared/razorpay.ts";

// Staff function (§15.3): the owner checks that their saved Razorpay keys work,
// by making a harmless authenticated read against Razorpay.
Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const cors = corsHeaders(req.headers.get("origin"));

  if (req.method !== "POST") {
    return jsonError("method_not_allowed", "Use POST.", cors);
  }

  try {
    const caller = await authenticate(req);
    if (!caller || caller.role !== "owner" || !caller.businessId) {
      return jsonError("not_authorised", "Only the owner can test the connection.", cors);
    }

    const supabase = adminClient();
    const keys = await loadRazorpayKeys(supabase, caller.businessId);
    if (!keys) {
      return jsonError("payment_not_configured", "No Razorpay keys saved yet.", cors);
    }

    const ping = await razorpayPing(keys);
    if (!ping.ok) {
      return jsonError("invalid_keys", ping.message ?? "Razorpay rejected these keys.", cors);
    }

    return json({ ok: true, keyId: keys.keyId }, 200, cors);
  } catch (error) {
    console.error("test-razorpay-connection_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

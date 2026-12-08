import { z } from "npm:zod@3";
import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { isRateLimited } from "../_shared/rateLimit.ts";
import { loadOutletContext } from "../_shared/outlet.ts";
import { outletSlugSchema, phoneSchema, zodErrorCode } from "../_shared/schemas.ts";
import { hashOtp } from "../_shared/otp.ts";

// Public function (§15.1): checks a redemption code before checkout. It does
// not consume the code — create-order re-checks and marks it verified when the
// order is actually placed, so a failed checkout can be retried.
const bodySchema = z.object({
  outletSlug: outletSlugSchema,
  phone: phoneSchema,
  code: z.string().regex(/^[0-9]{6}$/, "otp_invalid"),
});

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const cors = corsHeaders(req.headers.get("origin"));

  if (req.method !== "POST") {
    return jsonError("method_not_allowed", "Use POST.", cors);
  }

  try {
    const supabase = adminClient();
    if (await isRateLimited(supabase, req, "verify-otp", 10, 60)) {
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
      return jsonError(zodErrorCode(parsed.error), "Enter the 6 digit code we sent you.", cors);
    }
    const { outletSlug, phone, code } = parsed.data;

    const loaded = await loadOutletContext(supabase, outletSlug);
    if (!loaded.ok) return jsonError(loaded.code, loaded.message, cors);
    const { ctx } = loaded;

    if (!ctx.settings?.require_otp_on_redeem) {
      return jsonError("otp_unavailable", "OTP is not required at this outlet.", cors);
    }

    const { data: row, error } = await supabase
      .from("otp_codes")
      .select("id, code_hash, attempts")
      .eq("business_id", ctx.business.id)
      .eq("phone", phone)
      .is("verified_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return jsonError("server_error", error.message, cors);
    if (!row || row.attempts >= 5) {
      return jsonError("otp_invalid", "That code is not correct or has expired.", cors);
    }

    const hash = await hashOtp(code);
    if (hash !== row.code_hash) {
      await supabase.from("otp_codes").update({ attempts: row.attempts + 1 }).eq("id", row.id);
      return jsonError("otp_invalid", "That code is not correct or has expired.", cors);
    }

    // The code is returned so the checkout can pass it to create-order, which
    // performs the authoritative check and consumes it.
    return json({ ok: true, otpToken: code }, 200, cors);
  } catch (error) {
    console.error("verify-otp_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

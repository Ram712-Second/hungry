import { z } from "npm:zod@3";
import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { isRateLimited } from "../_shared/rateLimit.ts";
import { loadOutletContext } from "../_shared/outlet.ts";
import { outletSlugSchema, phoneSchema, zodErrorCode } from "../_shared/schemas.ts";
import { devOtp, hashOtp, randomOtp, sendSms } from "../_shared/otp.ts";

// Public function (§15.1): sends the optional redemption OTP. It only works
// when the business turned require_otp_on_redeem on. The code is stored as a
// hash and expires after five minutes; a successful call is rate limited.
const bodySchema = z.object({ outletSlug: outletSlugSchema, phone: phoneSchema });

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const cors = corsHeaders(req.headers.get("origin"));

  if (req.method !== "POST") {
    return jsonError("method_not_allowed", "Use POST.", cors);
  }

  try {
    const supabase = adminClient();
    if (await isRateLimited(supabase, req, "send-otp", 5, 60)) {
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
      return jsonError(zodErrorCode(parsed.error), "A valid outletSlug and phone are required.", cors);
    }
    const { outletSlug, phone } = parsed.data;

    const loaded = await loadOutletContext(supabase, outletSlug);
    if (!loaded.ok) return jsonError(loaded.code, loaded.message, cors);
    const { ctx } = loaded;

    if (!ctx.settings?.require_otp_on_redeem) {
      return jsonError("otp_unavailable", "OTP is not required at this outlet.", cors);
    }

    const code = devOtp() ?? randomOtp();
    const codeHash = await hashOtp(code);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

    // Retire older unused codes so only the newest one can be used.
    await supabase
      .from("otp_codes")
      .update({ verified_at: new Date().toISOString() })
      .eq("business_id", ctx.business.id)
      .eq("phone", phone)
      .is("verified_at", null);

    const { data: row, error: insertError } = await supabase
      .from("otp_codes")
      .insert({
        business_id: ctx.business.id,
        phone,
        code_hash: codeHash,
        expires_at: expiresAt,
      })
      .select("id")
      .single();
    if (insertError || !row) {
      console.error("send_otp_insert_error", insertError?.message);
      return jsonError("server_error", "We couldn't create a code. Please try again.", cors);
    }

    if (devOtp()) {
      return json(
        { ok: true, devCode: code, expiresInSeconds: 300, devMode: true },
        200,
        cors,
      );
    }

    const sms = await sendSms(phone, `${code} is your Roll & Load verification code. It expires in 5 minutes.`);
    if (!sms.configured) {
      await supabase.from("otp_codes").delete().eq("id", row.id);
      return jsonError(
        "otp_unavailable",
        "Phone verification isn't configured for this outlet yet.",
        cors,
      );
    }
    if (!sms.ok) {
      await supabase.from("otp_codes").delete().eq("id", row.id);
      return jsonError("sms_failed", "We couldn't send the code. Please try again.", cors);
    }

    return json({ ok: true, expiresInSeconds: 300 }, 200, cors);
  } catch (error) {
    console.error("send-otp_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

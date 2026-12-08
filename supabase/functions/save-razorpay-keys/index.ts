import { z } from "npm:zod@3";
import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { authenticate } from "../_shared/auth.ts";

// Staff function (§15.3): the owner saves their Razorpay keys. The public key
// id goes in business_secrets; the key secret and webhook secret go into Vault
// and are never returned.
const bodySchema = z.object({
  keyId: z.string().trim().min(1, "invalid_input").max(100, "invalid_input"),
  keySecret: z.string().trim().min(1, "invalid_input").max(200, "invalid_input"),
  webhookSecret: z.string().trim().min(1, "invalid_input").max(200, "invalid_input"),
});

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
      return jsonError("not_authorised", "Only the owner can save payment keys.", cors);
    }

    let payload: unknown;
    try {
      payload = await req.json();
    } catch {
      return jsonError("invalid_input", "Request body must be JSON.", cors);
    }
    const parsed = bodySchema.safeParse(payload);
    if (!parsed.success) {
      return jsonError("invalid_input", "keyId, keySecret and webhookSecret are required.", cors);
    }
    const { keyId, keySecret, webhookSecret } = parsed.data;

    const supabase = adminClient();
    const { data: existing } = await supabase
      .from("business_secrets")
      .select("razorpay_key_secret_vault_id, razorpay_webhook_secret_vault_id")
      .eq("business_id", caller.businessId)
      .maybeSingle();

    const { data: keySecretId, error: keyError } = await supabase.rpc("set_business_secret", {
      p_id: existing?.razorpay_key_secret_vault_id ?? null,
      p_value: keySecret,
      p_name: `razorpay_key_secret:${caller.businessId}`,
    });
    if (keyError) {
      console.error("save_key_secret_error", keyError.message);
      return jsonError("server_error", "We couldn't store the key secret.", cors);
    }

    const { data: webhookSecretId, error: webhookError } = await supabase.rpc("set_business_secret", {
      p_id: existing?.razorpay_webhook_secret_vault_id ?? null,
      p_value: webhookSecret,
      p_name: `razorpay_webhook_secret:${caller.businessId}`,
    });
    if (webhookError) {
      console.error("save_webhook_secret_error", webhookError.message);
      return jsonError("server_error", "We couldn't store the webhook secret.", cors);
    }

    const { error: upsertError } = await supabase.from("business_secrets").upsert(
      {
        business_id: caller.businessId,
        razorpay_key_id: keyId,
        razorpay_key_secret_vault_id: keySecretId,
        razorpay_webhook_secret_vault_id: webhookSecretId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "business_id" },
    );
    if (upsertError) {
      console.error("save_business_secrets_error", upsertError.message);
      return jsonError("server_error", "We couldn't save the keys.", cors);
    }

    await supabase.from("audit_logs").insert({
      business_id: caller.businessId,
      actor_id: caller.userId,
      action: "save_razorpay_keys",
      details: { key_id: keyId },
    });

    // Never echo the secrets back.
    return json({ ok: true, keyId }, 200, cors);
  } catch (error) {
    console.error("save-razorpay-keys_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

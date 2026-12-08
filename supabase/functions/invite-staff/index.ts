import { z } from "npm:zod@3";
import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { authenticate } from "../_shared/auth.ts";

// Staff function (§15.3): the owner adds a staff (kitchen) login. The new user
// always gets the staff role inside the owner's own business — an owner can
// never create another owner or a superadmin.
const bodySchema = z.object({
  email: z.string().trim().email("invalid_input").max(200, "invalid_input"),
  fullName: z.string().trim().max(120).optional(),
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
      return jsonError("not_authorised", "Only the owner can invite staff.", cors);
    }

    let payload: unknown;
    try {
      payload = await req.json();
    } catch {
      return jsonError("invalid_input", "Request body must be JSON.", cors);
    }
    const parsed = bodySchema.safeParse(payload);
    if (!parsed.success) {
      return jsonError("invalid_input", "A valid email is required.", cors);
    }
    const { email, fullName } = parsed.data;

    const supabase = adminClient();

    const { data: invited, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(
      email,
      { data: { full_name: fullName ?? "" } },
    );
    if (inviteError || !invited.user) {
      const message = inviteError?.message ?? "";
      if (/already/i.test(message)) {
        return jsonError("email_in_use", "That email already has an account.", cors);
      }
      console.error("invite_staff_error", message);
      return jsonError("server_error", "We couldn't send the invite.", cors);
    }

    const { error: profileError } = await supabase.from("profiles").insert({
      id: invited.user.id,
      business_id: caller.businessId,
      role: "staff",
      full_name: fullName ?? null,
      email,
    });
    if (profileError) {
      // Undo the Auth user so a profile-less login is never left behind.
      await supabase.auth.admin.deleteUser(invited.user.id);
      console.error("invite_staff_profile_error", profileError.message);
      return jsonError("server_error", "We couldn't create the staff profile.", cors);
    }

    await supabase.from("audit_logs").insert({
      business_id: caller.businessId,
      actor_id: caller.userId,
      action: "invite_staff",
      details: { email },
    });

    return json({ ok: true, email }, 201, cors);
  } catch (error) {
    console.error("invite-staff_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

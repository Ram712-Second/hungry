import { z } from "npm:zod@3";
import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { authenticate } from "../_shared/auth.ts";

// Staff function (§15.3): the superadmin adds a business. Creates the business,
// its default settings, the first outlet, a trial subscription and an owner
// login invite, and writes an audit log. The service role is used for the
// writes so the whole thing works even though the superadmin has no business.
const bodySchema = z.object({
  name: z.string().trim().min(1, "invalid_input").max(120, "invalid_input"),
  slug: z.string().trim().regex(/^[a-z0-9-]+$/, "invalid_input").max(60, "invalid_input"),
  ownerEmail: z.string().trim().email("invalid_input").max(200, "invalid_input"),
  ownerName: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(20).optional(),
  planId: z.string().uuid("invalid_input").optional(),
  logoUrl: z.string().max(2_000_000, "invalid_input").optional(),
  brandColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "invalid_input").optional(),
  status: z.enum(["pending", "active", "suspended"]).optional(),
  outletName: z.string().trim().min(1, "invalid_input").max(120, "invalid_input"),
  outletSlug: z.string().trim().regex(/^[a-z0-9-]+$/, "invalid_input").max(60, "invalid_input").optional(),
  outletAddress: z.string().trim().max(300).optional(),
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
    if (!caller || caller.role !== "superadmin") {
      return jsonError("not_authorised", "Only a superadmin can create businesses.", cors);
    }

    let payload: unknown;
    try {
      payload = await req.json();
    } catch {
      return jsonError("invalid_input", "Request body must be JSON.", cors);
    }
    const parsed = bodySchema.safeParse(payload);
    if (!parsed.success) {
      return jsonError("invalid_input", "Check the business details and try again.", cors);
    }
    const d = parsed.data;
    const outletSlug = d.outletSlug ?? d.slug;

    const supabase = adminClient();

    // Slugs are globally unique for both businesses and outlets.
    const [{ data: businessTaken }, { data: outletTaken }] = await Promise.all([
      supabase.from("businesses").select("id").eq("slug", d.slug).maybeSingle(),
      supabase.from("outlets").select("id").eq("slug", outletSlug).maybeSingle(),
    ]);
    if (businessTaken) return jsonError("slug_taken", "That business slug is already taken.", cors);
    if (outletTaken) return jsonError("slug_taken", "That outlet slug is already taken.", cors);

    // Default to the cheapest active plan when none is given.
    let planId: string | null = d.planId ?? null;
    if (!planId) {
      const { data: plan } = await supabase
        .from("plans")
        .select("id")
        .eq("is_active", true)
        .order("price_paise_monthly", { ascending: true })
        .limit(1)
        .maybeSingle();
      planId = plan?.id ?? null;
    }

    const { data: business, error: businessError } = await supabase
      .from("businesses")
      .insert({
        name: d.name,
        slug: d.slug,
        plan_id: planId,
        owner_email: d.ownerEmail,
        phone: d.phone ?? null,
        logo_url: d.logoUrl ?? null,
        brand_color: d.brandColor ?? "#F26B1D",
        status: d.status ?? "pending",
      })
      .select("id")
      .single();
    if (businessError || !business) {
      console.error("create_business_error", businessError?.message);
      return jsonError("server_error", "We couldn't create the business.", cors);
    }
    const businessId: string = business.id;

    // Anything that fails after this point removes the business (and everything
    // that cascades from it) so a half-built business is never left behind.
    const rollback = async (reason: string) => {
      console.error("create_business_rollback", reason);
      await supabase.from("businesses").delete().eq("id", businessId);
    };

    const { error: settingsError } = await supabase
      .from("business_settings")
      .insert({ business_id: businessId });
    if (settingsError) {
      await rollback(`settings:${settingsError.message}`);
      return jsonError("server_error", "We couldn't create the business settings.", cors);
    }

    const { data: outlet, error: outletError } = await supabase
      .from("outlets")
      .insert({
        business_id: businessId,
        name: d.outletName,
        slug: outletSlug,
        address: d.outletAddress ?? null,
      })
      .select("id")
      .single();
    if (outletError || !outlet) {
      await rollback(`outlet:${outletError?.message}`);
      return jsonError("server_error", "We couldn't create the first outlet.", cors);
    }

    if (planId) {
      const trialEnds = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      const { error: subscriptionError } = await supabase.from("subscriptions").insert({
        business_id: businessId,
        plan_id: planId,
        status: "trial",
        trial_ends_at: trialEnds,
        current_period_end: trialEnds,
      });
      if (subscriptionError) {
        await rollback(`subscription:${subscriptionError.message}`);
        return jsonError("server_error", "We couldn't start the subscription.", cors);
      }
    }

    // Invite the owner: this creates their Auth user and emails them a link.
    const { data: invited, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(
      d.ownerEmail,
      { data: { full_name: d.ownerName ?? "" } },
    );
    if (inviteError || !invited.user) {
      const message = inviteError?.message ?? "";
      await rollback(`invite:${message}`);
      if (/already/i.test(message)) {
        return jsonError("email_in_use", "That owner email already has an account.", cors);
      }
      return jsonError("server_error", "We couldn't send the owner invite.", cors);
    }

    const { error: profileError } = await supabase.from("profiles").insert({
      id: invited.user.id,
      business_id: businessId,
      role: "owner",
      full_name: d.ownerName ?? null,
      email: d.ownerEmail,
    });
    if (profileError) {
      await supabase.auth.admin.deleteUser(invited.user.id);
      await rollback(`profile:${profileError.message}`);
      return jsonError("server_error", "We couldn't create the owner profile.", cors);
    }

    await supabase.from("audit_logs").insert({
      business_id: businessId,
      actor_id: caller.userId,
      action: "create_business",
      details: { name: d.name, slug: d.slug, owner_email: d.ownerEmail, outlet_slug: outletSlug },
    });

    return json(
      { ok: true, businessId, outletId: outlet.id, slug: d.slug, ownerEmail: d.ownerEmail },
      201,
      cors,
    );
  } catch (error) {
    console.error("create-business_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

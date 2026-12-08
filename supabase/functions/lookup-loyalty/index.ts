import { z } from "npm:zod@3";
import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { isRateLimited } from "../_shared/rateLimit.ts";
import { loadOutletContext, publicLoyalty } from "../_shared/outlet.ts";
import { outletSlugSchema, phoneSchema, zodErrorCode } from "../_shared/schemas.ts";

// Public function (§15.1): loyalty progress for a phone number. Never returns a
// customer name or a full order history — only counts, rewards and the last ten
// tokens. The order id is included so the card can link back to a status page.
const bodySchema = z.object({ outletSlug: outletSlugSchema, phone: phoneSchema });

interface RecentOrderRow {
  id: string;
  token_number: number | null;
  total_paise: number;
  status: string;
  created_at: string;
  order_date: string;
}

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const cors = corsHeaders(req.headers.get("origin"));

  if (req.method !== "POST") {
    return jsonError("method_not_allowed", "Use POST.", cors);
  }

  try {
    const supabase = adminClient();
    if (await isRateLimited(supabase, req, "lookup-loyalty")) {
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
    const loyalty = publicLoyalty(ctx.settings, ctx.loyaltyEnabled);

    const { data: customer } = await supabase
      .from("customers")
      .select("id")
      .eq("business_id", ctx.business.id)
      .eq("phone", phone)
      .maybeSingle();

    if (!customer) {
      return json(
        {
          found: false,
          phone,
          stampsCurrent: 0,
          stampsAddedToday: 0,
          stampsLifetime: 0,
          rewardsEarned: 0,
          rewardsUsed: 0,
          totalSpentPaise: 0,
          loyalty,
          rewards: [],
          recentOrders: [],
        },
        200,
        cors,
      );
    }

    const [accountRes, logRes, rewardsRes, ordersRes, statsRes] = await Promise.all([
      supabase
        .from("loyalty_accounts")
        .select("stamps_current, stamps_lifetime")
        .eq("business_id", ctx.business.id)
        .eq("customer_id", customer.id)
        .maybeSingle(),
      supabase
        .from("loyalty_daily_log")
        .select("stamps_added")
        .eq("business_id", ctx.business.id)
        .eq("customer_id", customer.id)
        .eq("log_date", ctx.today)
        .maybeSingle(),
      supabase
        .from("loyalty_rewards")
        .select("id, expires_at, status, earned_at")
        .eq("business_id", ctx.business.id)
        .eq("customer_id", customer.id)
        .order("earned_at", { ascending: false })
        .limit(50),
      supabase
        .from("orders")
        .select("id, token_number, total_paise, status, created_at, order_date")
        .eq("business_id", ctx.business.id)
        .eq("customer_id", customer.id)
        .not("status", "in", "(pending_payment,cancelled)")
        .order("created_at", { ascending: false })
        .limit(10),
      supabase.rpc("customer_loyalty_stats", {
        p_business: ctx.business.id,
        p_customer: customer.id,
      }),
    ]);

    const firstError = accountRes.error ?? logRes.error ?? rewardsRes.error ?? ordersRes.error ?? statsRes.error;
    if (firstError) return jsonError("server_error", firstError.message, cors);

    const now = Date.now();
    const rewards = (rewardsRes.data ?? []).map((reward) => ({
      id: reward.id,
      earnedAt: reward.earned_at,
      expiresAt: reward.expires_at,
      status:
        reward.status === "available" &&
        reward.expires_at &&
        new Date(reward.expires_at).getTime() < now
          ? "expired"
          : reward.status,
    }));

    const recent = (ordersRes.data ?? []) as RecentOrderRow[];
    const stats = Array.isArray(statsRes.data) ? statsRes.data[0] : statsRes.data;

    return json(
      {
        found: true,
        phone,
        stampsCurrent: accountRes.data?.stamps_current ?? 0,
        stampsAddedToday: logRes.data?.stamps_added ?? 0,
        stampsLifetime: stats?.stamps_lifetime ?? accountRes.data?.stamps_lifetime ?? 0,
        rewardsEarned: stats?.rewards_earned ?? rewards.length,
        rewardsUsed: stats?.rewards_used ?? 0,
        totalSpentPaise: stats?.total_spent_paise ?? 0,
        loyalty,
        rewards,
        // Only the token, total, date and status — never the items or a name.
        recentOrders: recent.map((order) => ({
          id: order.id,
          token: order.token_number,
          totalPaise: order.total_paise,
          status: order.status,
          createdAt: order.created_at,
          orderDate: order.order_date,
        })),
      },
      200,
      cors,
    );
  } catch (error) {
    console.error("lookup-loyalty_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

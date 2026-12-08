import { z } from "npm:zod@3";
import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { isRateLimited } from "../_shared/rateLimit.ts";
import { loadOutletContext, publicLoyalty } from "../_shared/outlet.ts";
import { itemsSchema, outletSlugSchema, phoneSchema, zodErrorCode } from "../_shared/schemas.ts";

// Public function (§15.1): prices the cart before it is created. All money and
// loyalty numbers come from the database, never from the browser.
//
// `freeItemId` may be sent on its own (the UI knows which line the customer
// wants free but not which reward row to use); the earliest available reward
// for that phone is then selected automatically.
const bodySchema = z.object({
  outletSlug: outletSlugSchema,
  phone: phoneSchema,
  items: itemsSchema,
  rewardId: z.string().uuid("invalid_input").nullish(),
  freeItemId: z.string().uuid("invalid_input").nullish(),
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
    if (await isRateLimited(supabase, req, "preview-order")) {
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
      return jsonError(zodErrorCode(parsed.error), "A valid outletSlug, phone and items are required.", cors);
    }
    const { outletSlug, phone, items, rewardId: requestedRewardId, freeItemId } = parsed.data;

    const loaded = await loadOutletContext(supabase, outletSlug);
    if (!loaded.ok) return jsonError(loaded.code, loaded.message, cors);
    const { ctx } = loaded;
    if (!ctx.isOpen) {
      return jsonError("outlet_closed", "This outlet isn't accepting orders right now.", cors);
    }

    const ids = items.map((line) => line.itemId);
    const [menuRes, availRes] = await Promise.all([
      supabase
        .from("menu_items")
        .select("id, name, price_paise, counts_for_loyalty, reward_eligible, is_active, business_id")
        .in("id", ids),
      supabase
        .from("daily_availability")
        .select("item_id, is_available, is_sold_out")
        .eq("outlet_id", ctx.outlet.id)
        .eq("date", ctx.today)
        .in("item_id", ids),
    ]);
    const firstError = menuRes.error ?? availRes.error;
    if (firstError) return jsonError("server_error", firstError.message, cors);

    const byId = new Map((menuRes.data ?? []).map((item) => [item.id, item]));
    const availById = new Map((availRes.data ?? []).map((row) => [row.item_id, row]));

    const unavailable: string[] = [];
    for (const line of items) {
      const item = byId.get(line.itemId);
      const avail = availById.get(line.itemId);
      if (
        !item || item.business_id !== ctx.business.id || !item.is_active ||
        !avail || !avail.is_available || avail.is_sold_out
      ) {
        unavailable.push(item?.name ?? "Unknown item");
      }
    }
    if (unavailable.length > 0) {
      return jsonError("item_unavailable", `Not available right now: ${unavailable.join(", ")}.`, cors);
    }

    let subtotalPaise = 0;
    let loyaltyUnits = 0;
    for (const line of items) {
      const item = byId.get(line.itemId)!;
      subtotalPaise += item.price_paise * line.quantity;
      if (item.counts_for_loyalty) loyaltyUnits += line.quantity;
    }

    const { data: customer } = await supabase
      .from("customers")
      .select("id")
      .eq("business_id", ctx.business.id)
      .eq("phone", phone)
      .maybeSingle();
    const customerId: string | null = customer?.id ?? null;

    const nowIso = new Date().toISOString();
    const { data: availableRewardRows } = customerId
      ? await supabase
          .from("loyalty_rewards")
          .select("id, earned_at, expires_at, status")
          .eq("business_id", ctx.business.id)
          .eq("customer_id", customerId)
          .eq("status", "available")
          .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
          .order("earned_at", { ascending: true })
      : { data: [] as { id: string; earned_at: string; expires_at: string | null; status: string }[] };

    const availableRewards = (availableRewardRows ?? []).map((reward) => ({
      id: reward.id,
      earnedAt: reward.earned_at,
      expiresAt: reward.expires_at,
      status: reward.status,
    }));

    let discountPaise = 0;
    let appliedRewardId: string | null = null;

    if (freeItemId || requestedRewardId) {
      const rewardId = requestedRewardId ?? availableRewards[0]?.id ?? null;
      if (!rewardId || !availableRewards.some((reward) => reward.id === rewardId)) {
        return jsonError("reward_invalid", "That reward is no longer available.", cors);
      }
      if (!freeItemId || !items.some((line) => line.itemId === freeItemId)) {
        return jsonError("reward_invalid", "The free item must be in the cart.", cors);
      }

      const freeItem = byId.get(freeItemId)!;
      const scope = ctx.settings?.loyalty_reward_scope ?? "any_loyalty_item";
      const cheapestLoyalty = items
        .map((line) => byId.get(line.itemId)!)
        .filter((item) => item.counts_for_loyalty)
        .sort((a, b) => a.price_paise - b.price_paise)[0];
      const allowedByScope =
        scope === "selected_items"
          ? freeItem.reward_eligible
          : scope === "cheapest_only"
            ? cheapestLoyalty?.id === freeItem.id
            : freeItem.counts_for_loyalty;
      if (!allowedByScope) {
        return jsonError("reward_invalid", "That item cannot be the free reward.", cors);
      }

      discountPaise = freeItem.price_paise;
      appliedRewardId = rewardId;
      if (freeItem.counts_for_loyalty && !ctx.settings?.free_items_earn_stamps) {
        loyaltyUnits = Math.max(0, loyaltyUnits - 1); // the free item earns no stamp
      }
    }

    const enabled = ctx.loyaltyEnabled && (ctx.settings?.loyalty_enabled ?? false);
    const target = ctx.settings?.loyalty_target ?? 7;
    const dailyCap = ctx.settings?.loyalty_daily_cap ?? 2;

    let currentStamps = 0;
    let stampsAddedToday = 0;
    if (customerId) {
      const [accountRes, logRes] = await Promise.all([
        supabase
          .from("loyalty_accounts")
          .select("stamps_current")
          .eq("business_id", ctx.business.id)
          .eq("customer_id", customerId)
          .maybeSingle(),
        supabase
          .from("loyalty_daily_log")
          .select("stamps_added")
          .eq("business_id", ctx.business.id)
          .eq("customer_id", customerId)
          .eq("log_date", ctx.today)
          .maybeSingle(),
      ]);
      currentStamps = accountRes.data?.stamps_current ?? 0;
      stampsAddedToday = logRes.data?.stamps_added ?? 0;
    }

    const dailyCapRemaining = Math.max(0, dailyCap - stampsAddedToday);
    const stampsToAdd = enabled ? Math.max(0, Math.min(loyaltyUnits, dailyCapRemaining)) : 0;
    const projected = currentStamps + stampsToAdd;
    const earnsReward = enabled && projected >= target;
    const progressAfter = earnsReward ? projected % target : projected;
    const totalPaise = Math.max(0, subtotalPaise - discountPaise);

    return json(
      {
        found: Boolean(customerId),
        settings: publicLoyalty(ctx.settings, ctx.loyaltyEnabled),
        subtotalPaise,
        discountPaise,
        totalPaise,
        stampsToAdd,
        earnsReward,
        currentStamps,
        qualifyingItems: loyaltyUnits,
        dailyCapRemaining,
        progressAfter,
        progressAfterRemainder: progressAfter,
        availableRewards,
        rewardId: appliedRewardId,
        freeItemId: freeItemId ?? null,
      },
      200,
      cors,
    );
  } catch (error) {
    console.error("preview-order_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

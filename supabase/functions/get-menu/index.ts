import { z } from "npm:zod@3";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { adminClient } from "../_shared/supabase.ts";
import { json, jsonError } from "../_shared/http.ts";
import { corsHeaders, preflight } from "../_shared/cors.ts";
import { isRateLimited } from "../_shared/rateLimit.ts";
import { loadOutletContext, publicLoyalty } from "../_shared/outlet.ts";
import { outletSlugSchema, zodErrorCode } from "../_shared/schemas.ts";

// Public function (§15.1): powers the customer menu at /m/:outletSlug.
const bodySchema = z.object({ outletSlug: outletSlugSchema });

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  const cors = corsHeaders(req.headers.get("origin"));

  if (req.method !== "POST") {
    return jsonError("method_not_allowed", "Use POST.", cors);
  }

  try {
    const supabase = adminClient();
    if (await isRateLimited(supabase, req, "get-menu")) {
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
      return jsonError(zodErrorCode(parsed.error), "A valid outletSlug is required.", cors);
    }

    const loaded = await loadOutletContext(supabase, parsed.data.outletSlug);
    if (!loaded.ok) return jsonError(loaded.code, loaded.message, cors);
    const { ctx } = loaded;

    const [categoriesRes, itemsRes, availabilityRes, bestSellers] = await Promise.all([
      supabase
        .from("categories")
        .select("id, name, sort_order")
        .eq("business_id", ctx.business.id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("menu_items")
        .select(
          "id, category_id, name, description, price_paise, image_url, is_veg, counts_for_loyalty, reward_eligible, sort_order",
        )
        .eq("business_id", ctx.business.id)
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("daily_availability")
        .select("item_id, is_available, is_sold_out")
        .eq("outlet_id", ctx.outlet.id)
        .eq("date", ctx.today),
      topBestSellers(supabase, ctx.business.id),
    ]);

    const firstError = categoriesRes.error ?? itemsRes.error ?? availabilityRes.error;
    if (firstError) return jsonError("server_error", firstError.message, cors);

    const availability = new Map(
      (availabilityRes.data ?? []).map((row) => [row.item_id, row]),
    );

    const items = (itemsRes.data ?? [])
      .filter((item) => {
        const row = availability.get(item.id);
        // create-order requires a row for today; the public menu must match.
        // Sold-out items stay visible with the flag so the card can disable them.
        return Boolean(row) && row.is_available;
      })
      .map((item) => ({
        id: item.id,
        categoryId: item.category_id,
        name: item.name,
        description: item.description,
        pricePaise: item.price_paise,
        imageUrl: item.image_url,
        isVeg: item.is_veg,
        countsForLoyalty: item.counts_for_loyalty,
        rewardEligible: item.reward_eligible,
        isSoldOut: availability.get(item.id)?.is_sold_out ?? false,
        isBestSeller: bestSellers.has(item.id),
      }));

    return json(
      {
        business: {
          id: ctx.business.id,
          name: ctx.business.name,
          logoUrl: ctx.business.logo_url,
          brandColor: ctx.business.brand_color,
          status: ctx.business.status,
        },
        outlet: {
          id: ctx.outlet.id,
          name: ctx.outlet.name,
          slug: ctx.outlet.slug,
          address: ctx.outlet.address,
          isOpen: ctx.isOpen,
        },
        categories: (categoriesRes.data ?? []).map((c) => ({
          id: c.id,
          name: c.name,
          sort: c.sort_order,
        })),
        items,
        loyalty: publicLoyalty(ctx.settings, ctx.loyaltyEnabled),
        // The frontend service reads `acceptingOrders`; keep `acceptsOrders`
        // as an alias for any external caller of this public function.
        acceptingOrders: ctx.isOpen,
        acceptsOrders: ctx.isOpen,
        pickupNote: ctx.settings?.pickup_note ?? null,
        welcomeMessage: ctx.settings?.welcome_message ?? null,
        closedReason: ctx.isOpen ? null : "This outlet isn't accepting orders right now.",
      },
      200,
      cors,
    );
  } catch (error) {
    console.error("get-menu_error", error instanceof Error ? error.message : String(error));
    return jsonError("server_error", "Something went wrong.", cors);
  }
});

// "Best seller" = top 2 items by units sold in the last 7 days.
async function topBestSellers(
  supabase: SupabaseClient,
  businessId: string,
): Promise<Set<string>> {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("order_items")
    .select("item_id, quantity, orders!inner(business_id, status, paid_at)")
    .eq("orders.business_id", businessId)
    .in("orders.status", ["paid", "preparing", "ready", "collected"])
    .gte("orders.paid_at", since);
  if (error) return new Set();

  const totals = new Map<string, number>();
  for (const row of data ?? []) {
    if (!row.item_id) continue;
    totals.set(row.item_id, (totals.get(row.item_id) ?? 0) + (row.quantity ?? 0));
  }
  return new Set(
    [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([id]) => id),
  );
}

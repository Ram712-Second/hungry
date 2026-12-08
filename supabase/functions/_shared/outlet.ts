import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { indiaDate, isWithinOrderHours } from "./time.ts";

export interface BusinessSettingsRow {
  loyalty_enabled: boolean;
  loyalty_target: number;
  loyalty_daily_cap: number;
  loyalty_reward_expiry_days: number | null;
  loyalty_reward_scope: string;
  accepts_orders: boolean;
  require_otp_on_redeem: boolean;
  order_hours: unknown;
  pickup_note: string | null;
  welcome_message: string | null;
}

export interface OutletContext {
  outlet: {
    id: string;
    business_id: string;
    name: string;
    slug: string;
    address: string | null;
    is_open: boolean;
  };
  business: {
    id: string;
    name: string;
    logo_url: string | null;
    brand_color: string;
    status: string;
    feature_flags: unknown;
  };
  settings: BusinessSettingsRow | null;
  /** Superadmin feature flag, defaulting to true when the key is absent. */
  loyaltyEnabled: boolean;
  isOpen: boolean;
  today: string;
}

/** Reads a superadmin feature flag; a missing key means enabled. */
export function featureEnabled(flags: unknown, key: string): boolean {
  if (!flags || typeof flags !== "object") return true;
  const value = (flags as Record<string, unknown>)[key];
  return value === undefined ? true : value !== false && value !== "false";
}

export type LoadResult =
  | { ok: true; ctx: OutletContext }
  | { ok: false; code: string; message: string };

// The public slice of the loyalty rules a customer is allowed to see.
// `featureOn` is the superadmin loyalty flag; turning it off hides the loyalty
// programme even if the business's own setting says enabled.
export function publicLoyalty(settings: BusinessSettingsRow | null, featureOn = true) {
  return {
    enabled: featureOn && (settings?.loyalty_enabled ?? false),
    target: settings?.loyalty_target ?? 7,
    dailyCap: settings?.loyalty_daily_cap ?? 2,
    expiryDays: settings?.loyalty_reward_expiry_days ?? null,
    scope: settings?.loyalty_reward_scope ?? "any_loyalty_item",
    freeItemsEarnStamps: settings?.free_items_earn_stamps ?? false,
    requireOtpOnRedeem: settings?.require_otp_on_redeem ?? false,
  };
}

// Shared by get-menu, lookup-loyalty and preview-order: resolves /m/:slug to the
// outlet, its business and public settings, and works out whether it is open.
export async function loadOutletContext(
  supabase: SupabaseClient,
  outletSlug: string,
): Promise<LoadResult> {
  const { data: outlet, error: outletError } = await supabase
    .from("outlets")
    .select("id, business_id, name, slug, address, is_open")
    .eq("slug", outletSlug)
    .maybeSingle();
  if (outletError) return { ok: false, code: "server_error", message: outletError.message };
  if (!outlet) {
    return { ok: false, code: "outlet_not_found", message: "We couldn't find this outlet." };
  }

  const { data: business, error: businessError } = await supabase
    .from("businesses")
    .select("id, name, logo_url, brand_color, status, feature_flags")
    .eq("id", outlet.business_id)
    .maybeSingle();
  if (businessError) return { ok: false, code: "server_error", message: businessError.message };
  if (!business) {
    return { ok: false, code: "outlet_not_found", message: "This outlet is not linked to a business yet." };
  }

  const { data: settings, error: settingsError } = await supabase
    .from("business_settings")
    .select(
      "loyalty_enabled, loyalty_target, loyalty_daily_cap, loyalty_reward_expiry_days, loyalty_reward_scope, accepts_orders, require_otp_on_redeem, order_hours, pickup_note, welcome_message",
    )
    .eq("business_id", outlet.business_id)
    .maybeSingle();
  if (settingsError) return { ok: false, code: "server_error", message: settingsError.message };

  const isOpen =
    business.status === "active" &&
    outlet.is_open &&
    (settings?.accepts_orders ?? true) &&
    isWithinOrderHours(settings?.order_hours);

  return {
    ok: true,
    ctx: {
      outlet,
      business,
      settings: settings ?? null,
      loyaltyEnabled: featureEnabled(business.feature_flags, "loyalty"),
      isOpen,
      today: indiaDate(),
    },
  };
}

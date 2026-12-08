import { supabase } from "@/lib/supabase";
import { authService } from "./authService";
import { throwIfError } from "./backend";

/**
 * The tenant the owner/staff pages operate on. Set by the logged-in session.
 *
 * The pages call these helpers during render, so they must stay synchronous.
 * They read from a small in-memory cache that `primeContext()` (after login)
 * and `menuService.getMenu()` (on the public menu) fill in.
 */

export const DEFAULT_BUSINESS_ID = "b_roll";
export const DEFAULT_OUTLET_ID = "o_truck1";
export const DEFAULT_OUTLET_SLUG = "truck1";
export const DEFAULT_BUSINESS_SLUG = "roll-and-load";

interface OutletLite {
  id: string;
  businessId: string;
  name: string;
  slug: string;
  address: string;
  isOpen: boolean;
}

const businessNames = new Map<string, string>();
const outletsById = new Map<string, OutletLite>();
const primaryOutletByBusiness = new Map<string, OutletLite>();
let primedBusinessId: string | null = null;
let publicBusinessId: string | null = null;
let publicOutletSlug: string | null = null;

/** Records the public outlet a customer is browsing (no login). */
export function rememberPublicContext(businessId: string, outletSlug: string): void {
  publicBusinessId = businessId;
  publicOutletSlug = outletSlug;
}

/** Records a business/outlet the app has seen, so the sync helpers can resolve names. */
export function rememberBusiness(id: string, name: string): void {
  if (id) businessNames.set(id, name);
}

export function rememberOutlet(outlet: OutletLite): void {
  outletsById.set(outlet.id, outlet);
  if (!primaryOutletByBusiness.has(outlet.businessId)) {
    primaryOutletByBusiness.set(outlet.businessId, outlet);
  }
}

/** Loads the logged-in business and its outlets into the cache (owner/staff). */
export async function primeContext(businessId: string | null): Promise<void> {
  if (!businessId) {
    primedBusinessId = null;
    return;
  }
  if (primedBusinessId === businessId) return;

  const [businessRes, outletsRes] = await Promise.all([
    supabase.from("businesses").select("id, name").eq("id", businessId).maybeSingle(),
    supabase
      .from("outlets")
      .select("id, business_id, name, slug, address, is_open")
      .eq("business_id", businessId)
      .order("created_at", { ascending: true }),
  ]);
  throwIfError(businessRes.error);
  throwIfError(outletsRes.error);

  if (businessRes.data) rememberBusiness(businessRes.data.id, businessRes.data.name);
  (outletsRes.data ?? []).forEach((outlet) =>
    rememberOutlet({
      id: outlet.id,
      businessId: outlet.business_id,
      name: outlet.name,
      slug: outlet.slug,
      address: outlet.address ?? "",
      isOpen: outlet.is_open,
    }),
  );
  primedBusinessId = businessId;
}

export function activeBusinessId(): string {
  return (
    authService.currentUser()?.businessId ??
    primedBusinessId ??
    publicBusinessId ??
    DEFAULT_BUSINESS_ID
  );
}

export function activeOutletId(): string {
  const businessId = activeBusinessId();
  return primaryOutletByBusiness.get(businessId)?.id ?? DEFAULT_OUTLET_ID;
}

export function activeOutletSlug(): string {
  const businessId = activeBusinessId();
  return primaryOutletByBusiness.get(businessId)?.slug ?? publicOutletSlug ?? DEFAULT_OUTLET_SLUG;
}

export function businessName(businessId: string): string {
  return businessNames.get(businessId) ?? "Business";
}

export function outletName(outletId: string): string {
  return outletsById.get(outletId)?.name ?? "Outlet";
}

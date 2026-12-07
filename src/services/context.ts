import { db } from "@/mock/db";
import { authService } from "./authService";

/** The tenant the owner/staff pages operate on. Set by the logged-in session. */
export const DEFAULT_BUSINESS_ID = "b_roll";
export const DEFAULT_OUTLET_ID = "o_truck1";
export const DEFAULT_OUTLET_SLUG = "truck1";
export const DEFAULT_BUSINESS_SLUG = "roll-and-load";

export function activeBusinessId(): string {
  return authService.currentUser()?.businessId ?? DEFAULT_BUSINESS_ID;
}

export function activeOutletId(): string {
  const businessId = activeBusinessId();
  return db.outlets.find((o) => o.businessId === businessId)?.id ?? DEFAULT_OUTLET_ID;
}

export function businessName(businessId: string): string {
  return db.businesses.find((b) => b.id === businessId)?.name ?? "Business";
}

export function outletName(outletId: string): string {
  return db.outlets.find((o) => o.id === outletId)?.name ?? "Outlet";
}

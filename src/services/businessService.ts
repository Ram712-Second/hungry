import type { BusinessSettings, Outlet, StaffUser } from "@/types";
import { db } from "@/mock/db";
import { fail, withDelay, withMutation } from "./api";
import { activeBusinessId } from "./context";

export const businessService = {
  async getSettings(businessId = activeBusinessId()): Promise<BusinessSettings> {
    const settings = db.businessSettings.find((s) => s.businessId === businessId);
    await withDelay(null);
    if (!settings) fail("We couldn't load your business settings.");
    return { ...settings };
  },

  async saveSettings(settings: BusinessSettings): Promise<BusinessSettings> {
    await withMutation(null);
    const index = db.businessSettings.findIndex((s) => s.businessId === settings.businessId);
    if (index >= 0) db.businessSettings[index] = { ...db.businessSettings[index], ...settings };
    else db.businessSettings.push({ ...settings });

    // Keep the business record in sync with branding.
    const business = db.businesses.find((b) => b.id === settings.businessId);
    if (business) {
      business.name = settings.name;
      business.logoUrl = settings.logoUrl;
      business.brandColor = settings.brandColor;
    }
    return withMutation({ ...settings });
  },

  /** DEMO ONLY — dummy "Test connection" for the payments card. */
  async testPaymentConnection(): Promise<{ ok: boolean; message: string }> {
    await withMutation(null, 800);
    return { ok: true, message: "Connected to Razorpay (test mode). No real keys are used." };
  },

  async listStaff(businessId = activeBusinessId()): Promise<StaffUser[]> {
    const rows = db.staff
      .filter((s) => s.businessId === businessId)
      .map((s, index) => ({ ...s, ordersToday: s.active ? 12 - index * 3 : 0 }));
    return withDelay(rows);
  },

  async saveStaff(user: StaffUser): Promise<StaffUser> {
    await withMutation(null);
    const index = db.staff.findIndex((s) => s.id === user.id);
    if (index >= 0) db.staff[index] = { ...db.staff[index], ...user };
    else db.staff.push({ ...user });
    return withMutation({ ...user });
  },

  async deactivateStaff(id: string): Promise<StaffUser> {
    await withMutation(null);
    const user = db.staff.find((s) => s.id === id);
    if (!user) fail("That staff member no longer exists.");
    user.active = false;
    return withMutation({ ...user });
  },

  /** DEMO ONLY — dummy password reset. */
  async resetStaffPassword(id: string): Promise<{ sentTo: string }> {
    const user = db.staff.find((s) => s.id === id);
    await withMutation(null, 700);
    if (!user) fail("That staff member no longer exists.");
    return { sentTo: user.email };
  },

  async listOutlets(businessId = activeBusinessId()): Promise<Outlet[]> {
    return withDelay(db.outlets.filter((o) => o.businessId === businessId));
  },

  async saveOutlet(outlet: Outlet): Promise<Outlet> {
    await withMutation(null);
    const index = db.outlets.findIndex((o) => o.id === outlet.id);
    if (index >= 0) db.outlets[index] = { ...db.outlets[index], ...outlet };
    else db.outlets.push({ ...outlet });
    return withMutation({ ...outlet });
  },

  async setAcceptingOrders(businessId: string, accepting: boolean): Promise<boolean> {
    await withMutation(null, 260);
    const settings = db.businessSettings.find((s) => s.businessId === businessId);
    if (!settings) fail("Business settings not found.");
    settings.acceptingOrders = accepting;
    return withMutation(accepting);
  },
};

import type { BusinessSettings, OpeningHours, Outlet, StaffUser } from "@/types";
import { supabase } from "@/lib/supabase";
import { invokeFunction, throwIfError } from "./backend";
import { activeBusinessId } from "./context";
import { authService } from "./authService";

/** Weekday label ⇄ the 3-letter key used in `business_settings.order_hours`. */
const DAYS: { label: string; key: string }[] = [
  { label: "Monday", key: "mon" },
  { label: "Tuesday", key: "tue" },
  { label: "Wednesday", key: "wed" },
  { label: "Thursday", key: "thu" },
  { label: "Friday", key: "fri" },
  { label: "Saturday", key: "sat" },
  { label: "Sunday", key: "sun" },
];

function decodeOrderHours(orderHours: unknown): OpeningHours[] {
  const config = (orderHours && typeof orderHours === "object" ? orderHours : {}) as Record<
    string,
    { open?: string; close?: string; closed?: boolean }
  >;
  return DAYS.map(({ label, key }) => {
    const row = config[key];
    if (!row) return { day: label, open: "11:00", close: "22:00", closed: false };
    return {
      day: label,
      open: row.open ?? "11:00",
      close: row.close ?? "22:00",
      closed: Boolean(row.closed),
    };
  });
}

function encodeOrderHours(rows: OpeningHours[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  rows.forEach((row) => {
    const key = DAYS.find((day) => day.label === row.day)?.key;
    if (!key) return;
    out[key] = row.closed ? { closed: true } : { open: row.open, close: row.close };
  });
  return out;
}

function mapOutlet(row: {
  id: string;
  business_id: string;
  name: string;
  slug: string;
  address: string | null;
  is_open: boolean;
}): Outlet {
  return {
    id: row.id,
    businessId: row.business_id,
    name: row.name,
    slug: row.slug,
    address: row.address ?? "",
    isOpen: row.is_open,
  };
}

export const businessService = {
  async getSettings(businessId = activeBusinessId()): Promise<BusinessSettings> {
    const [businessRes, settingsRes, keysRes] = await Promise.all([
      supabase
        .from("businesses")
        .select("id, name, logo_url, brand_color")
        .eq("id", businessId)
        .maybeSingle(),
      supabase.from("business_settings").select("*").eq("business_id", businessId).maybeSingle(),
      supabase
        .from("audit_logs")
        .select("details, created_at")
        .eq("business_id", businessId)
        .eq("action", "save_razorpay_keys")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (businessRes.error) throw new Error(businessRes.error.message);
    if (settingsRes.error) throw new Error(settingsRes.error.message);
    if (!businessRes.data) throw new Error("We couldn't load your business settings.");

    const business = businessRes.data;
    const settings = settingsRes.data;
    const keyId = (keysRes.data?.details as { key_id?: string } | null)?.key_id ?? "";

    return {
      businessId,
      name: business.name,
      logoUrl: business.logo_url ?? "",
      brandColor: business.brand_color,
      welcomeMessage: settings?.welcome_message ?? "",
      acceptingOrders: settings?.accepts_orders ?? true,
      openingHours: decodeOrderHours(settings?.order_hours),
      unpaidOrderTimeoutMinutes: settings?.pending_order_timeout_minutes ?? 15,
      pickupInstructions: settings?.pickup_note ?? "",
      razorpayKeyId: keyId,
      razorpaySecretSet: Boolean(keyId),
      paymentConnected: Boolean(keyId),
      lastSettlementNote: "",
      notificationSound: true,
      notificationSms: false,
      paused: !(settings?.accepts_orders ?? true),
    };
  },

  async saveSettings(settings: BusinessSettings): Promise<BusinessSettings> {
    const businessRes = await supabase
      .from("businesses")
      .update({ name: settings.name, logo_url: settings.logoUrl, brand_color: settings.brandColor })
      .eq("id", settings.businessId);
    if (businessRes.error) throw new Error(businessRes.error.message);

    const settingsRes = await supabase.from("business_settings").upsert(
      {
        business_id: settings.businessId,
        accepts_orders: settings.acceptingOrders,
        order_hours: encodeOrderHours(settings.openingHours),
        pickup_note: settings.pickupInstructions,
        welcome_message: settings.welcomeMessage,
        pending_order_timeout_minutes: settings.unpaidOrderTimeoutMinutes,
        updated_by: authService.currentUser()?.userId ?? null,
      },
      { onConflict: "business_id" },
    );
    if (settingsRes.error) throw new Error(settingsRes.error.message);

    return { ...settings };
  },

  /** Owner-only: stores the Razorpay keys (secrets never leave the server). */
  async savePaymentKeys(input: {
    keyId: string;
    keySecret: string;
    webhookSecret: string;
  }): Promise<{ keyId: string }> {
    return invokeFunction<{ keyId: string }>("save-razorpay-keys", input);
  },

  /** Owner-only: asks the backend to make a harmless read against Razorpay. */
  async testPaymentConnection(): Promise<{ ok: boolean; message: string }> {
    const result = await invokeFunction<{ ok: boolean; keyId: string }>("test-razorpay-connection");
    return { ok: result.ok, message: `Connected to Razorpay with key ${result.keyId}.` };
  },

  async listStaff(businessId = activeBusinessId()): Promise<StaffUser[]> {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, business_id, is_active")
      .eq("business_id", businessId)
      .order("created_at", { ascending: true });
    throwIfError(error);
    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.full_name ?? "",
      email: row.email ?? "",
      role: row.role,
      active: row.is_active,
      businessId: row.business_id,
    }));
  },

  async saveStaff(user: StaffUser): Promise<StaffUser> {
    const isExisting = /^[0-9a-f-]{36}$/i.test(user.id);
    if (isExisting) {
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: user.name, role: user.role })
        .eq("id", user.id);
      throwIfError(error);
      return { ...user };
    }

    // New team member: the Edge Function creates their auth user + profile.
    await invokeFunction("invite-staff", { email: user.email, fullName: user.name });
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, business_id, is_active")
      .eq("business_id", user.businessId)
      .eq("email", user.email)
      .maybeSingle();
    throwIfError(error);
    if (!data) return { ...user, id: `pending:${user.email}` };
    return {
      id: data.id,
      name: data.full_name ?? user.name,
      email: data.email ?? user.email,
      role: data.role,
      active: data.is_active,
      businessId: data.business_id,
    };
  },

  async deactivateStaff(id: string): Promise<StaffUser> {
    const { data, error } = await supabase
      .from("profiles")
      .update({ is_active: false })
      .eq("id", id)
      .select("id, full_name, email, role, business_id, is_active")
      .single();
    throwIfError(error);
    if (!data) throw new Error("That staff member no longer exists.");
    return {
      id: data.id,
      name: data.full_name ?? "",
      email: data.email ?? "",
      role: data.role,
      active: data.is_active,
      businessId: data.business_id,
    };
  },

  async resetStaffPassword(id: string): Promise<{ sentTo: string }> {
    const { data, error } = await supabase
      .from("profiles")
      .select("email")
      .eq("id", id)
      .maybeSingle();
    throwIfError(error);
    if (!data?.email) throw new Error("That staff member no longer exists.");
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(data.email, {
      redirectTo: `${window.location.origin}/login`,
    });
    throwIfError(resetError);
    return { sentTo: data.email };
  },

  async listOutlets(businessId = activeBusinessId()): Promise<Outlet[]> {
    const { data, error } = await supabase
      .from("outlets")
      .select("id, business_id, name, slug, address, is_open")
      .eq("business_id", businessId)
      .order("created_at", { ascending: true });
    throwIfError(error);
    return (data ?? []).map(mapOutlet);
  },

  async saveOutlet(outlet: Outlet): Promise<Outlet> {
    const isExisting = /^[0-9a-f-]{36}$/i.test(outlet.id);
    const payload = {
      business_id: outlet.businessId,
      name: outlet.name,
      slug: outlet.slug,
      address: outlet.address,
      is_open: outlet.isOpen,
    };
    if (isExisting) {
      const { data, error } = await supabase
        .from("outlets")
        .update(payload)
        .eq("id", outlet.id)
        .select("id, business_id, name, slug, address, is_open")
        .single();
      throwIfError(error);
      if (!data) throw new Error("We couldn't save this outlet.");
      return mapOutlet(data);
    }
    const { data, error } = await supabase
      .from("outlets")
      .insert(payload)
      .select("id, business_id, name, slug, address, is_open")
      .single();
    throwIfError(error);
    if (!data) throw new Error("We couldn't save this outlet.");
    return mapOutlet(data);
  },

  async setAcceptingOrders(businessId: string, accepting: boolean): Promise<boolean> {
    const { error } = await supabase
      .from("business_settings")
      .update({ accepts_orders: accepting, updated_by: authService.currentUser()?.userId ?? null })
      .eq("business_id", businessId);
    throwIfError(error);
    return accepting;
  },
};

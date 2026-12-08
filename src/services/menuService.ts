import type {
  Business,
  Category,
  DailyAvailability,
  LoyaltySettings,
  MenuItem,
  Outlet,
  RewardScope,
} from "@/types";
import { supabase } from "@/lib/supabase";
import { activeBusinessId, rememberBusiness, rememberOutlet, rememberPublicContext } from "./context";
import { invokeFunction, throwIfError } from "./backend";

export interface CustomerMenuItem extends MenuItem {
  rewardEligible?: boolean;
  isAvailableToday: boolean;
  isSoldOut: boolean;
  isBestSeller: boolean;
}

export interface CustomerMenu {
  business: Business;
  outlet: Outlet;
  categories: Category[];
  items: CustomerMenuItem[];
  loyalty: LoyaltySettings;
  acceptingOrders: boolean;
  closedReason: string | null;
  pickupNote?: string | null;
  welcomeMessage?: string | null;
}

interface PublicLoyalty {
  enabled: boolean;
  target: number;
  dailyCap: number;
  expiryDays: number | null;
  scope: RewardScope;
  freeItemsEarnStamps?: boolean;
  requireOtpOnRedeem?: boolean;
}

interface GetMenuResponse {
  business: {
    id: string;
    name: string;
    logoUrl: string | null;
    brandColor: string;
    status: Business["status"];
  };
  outlet: {
    id: string;
    name: string;
    slug: string;
    address: string | null;
    isOpen: boolean;
  };
  categories: { id: string; name: string; sort: number }[];
  items: {
    id: string;
    categoryId: string | null;
    name: string;
    description: string | null;
    pricePaise: number;
    imageUrl: string | null;
    isVeg: boolean;
    countsForLoyalty: boolean;
    rewardEligible: boolean;
    isSoldOut: boolean;
    isBestSeller: boolean;
  }[];
  loyalty: PublicLoyalty;
  acceptingOrders: boolean;
  closedReason: string | null;
  pickupNote: string | null;
  welcomeMessage: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function toLoyalty(loyalty: PublicLoyalty): LoyaltySettings {
  return {
    enabled: loyalty.enabled,
    target: loyalty.target,
    dailyCap: loyalty.dailyCap,
    rewardExpiryDays: loyalty.expiryDays,
    rewardScope: loyalty.scope,
    freeItemsEarnStamps: loyalty.freeItemsEarnStamps ?? false,
    requireOtpOnRedeem: loyalty.requireOtpOnRedeem ?? false,
  };
}

function toBusiness(business: GetMenuResponse["business"]): Business {
  return {
    id: business.id,
    name: business.name,
    slug: "",
    logoUrl: business.logoUrl ?? "",
    brandColor: business.brandColor,
    status: business.status,
    planId: "",
    createdAt: "",
    featureFlags: { loyalty: true, customBranding: true, reports: true },
  };
}

function mapItemRow(row: {
  id: string;
  business_id: string;
  category_id: string | null;
  name: string;
  description: string | null;
  price_paise: number;
  image_url: string | null;
  is_veg: boolean;
  counts_for_loyalty: boolean;
  reward_eligible: boolean;
  is_active: boolean;
}): MenuItem {
  return {
    id: row.id,
    businessId: row.business_id,
    categoryId: row.category_id ?? "",
    name: row.name,
    description: row.description ?? "",
    pricePaise: row.price_paise,
    imageUrl: row.image_url ?? "",
    isVeg: row.is_veg,
    countsForLoyalty: row.counts_for_loyalty,
    rewardEligible: row.reward_eligible,
    isActive: row.is_active,
  };
}

export const menuService = {
  /** Menu page (/m/:outletSlug) — only today's available items are returned. */
  async getMenu(outletSlug: string): Promise<CustomerMenu> {
    const data = await invokeFunction<GetMenuResponse>("get-menu", { outletSlug });
    const business = toBusiness(data.business);
    const outlet: Outlet = {
      id: data.outlet.id,
      businessId: data.business.id,
      name: data.outlet.name,
      slug: data.outlet.slug,
      address: data.outlet.address ?? "",
      isOpen: data.outlet.isOpen,
    };

    rememberBusiness(business.id, business.name);
    rememberOutlet(outlet);
    rememberPublicContext(business.id, outlet.slug);

    const items: CustomerMenuItem[] = data.items.map((item) => ({
      id: item.id,
      businessId: business.id,
      categoryId: item.categoryId ?? "",
      name: item.name,
      description: item.description ?? "",
      pricePaise: item.pricePaise,
      imageUrl: item.imageUrl ?? "",
      isVeg: item.isVeg,
      countsForLoyalty: item.countsForLoyalty,
      rewardEligible: item.rewardEligible,
      isActive: true,
      isAvailableToday: !item.isSoldOut,
      isSoldOut: item.isSoldOut,
      isBestSeller: item.isBestSeller,
    }));

    return {
      business,
      outlet,
      categories: data.categories.map((category) => ({
        id: category.id,
        businessId: business.id,
        name: category.name,
        sort: category.sort,
      })),
      items,
      loyalty: toLoyalty(data.loyalty),
      acceptingOrders: data.acceptingOrders,
      closedReason: data.closedReason,
      pickupNote: data.pickupNote,
      welcomeMessage: data.welcomeMessage,
    };
  },

  /** Admin: menu items table. */
  async getItems(businessId = activeBusinessId()): Promise<MenuItem[]> {
    const [{ data, error }, { data: sales, error: salesError }] = await Promise.all([
      supabase
        .from("menu_items")
        .select(
          "id, business_id, category_id, name, description, price_paise, image_url, is_veg, counts_for_loyalty, reward_eligible, is_active",
        )
        .eq("business_id", businessId)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("order_items")
        .select("item_id, quantity, unit_price_paise, orders!inner(business_id, status, paid_at)")
        .eq("business_id", businessId)
        .in("orders.status", ["paid", "preparing", "ready", "collected"])
        .gte("orders.paid_at", new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()),
    ]);
    throwIfError(error);
    // The sales roll-up is best-effort: a menu must still load if it fails.
    if (salesError) console.warn("item sales roll-up failed", salesError.message);

    const totals = new Map<string, { units: number; paise: number }>();
    for (const row of sales ?? []) {
      if (!row.item_id) continue;
      const entry = totals.get(row.item_id) ?? { units: 0, paise: 0 };
      entry.units += row.quantity ?? 0;
      entry.paise += (row.quantity ?? 0) * (row.unit_price_paise ?? 0);
      totals.set(row.item_id, entry);
    }

    return (data ?? []).map((row) => {
      const entry = totals.get(row.id);
      return {
        ...mapItemRow(row),
        soldLast7Days: entry?.units ?? 0,
        salesLast7DaysPaise: entry?.paise ?? 0,
      };
    });
  },

  async getCategories(businessId = activeBusinessId()): Promise<Category[]> {
    const { data, error } = await supabase
      .from("categories")
      .select("id, business_id, name, sort_order")
      .eq("business_id", businessId)
      .order("sort_order", { ascending: true });
    throwIfError(error);
    return (data ?? []).map((row) => ({
      id: row.id,
      businessId: row.business_id,
      name: row.name,
      sort: row.sort_order,
    }));
  },

  async saveItem(item: MenuItem): Promise<MenuItem> {
    const payload = {
      business_id: item.businessId,
      category_id: item.categoryId || null,
      name: item.name,
      description: item.description || null,
      price_paise: item.pricePaise,
      image_url: item.imageUrl || null,
      is_veg: item.isVeg,
      counts_for_loyalty: item.countsForLoyalty,
      reward_eligible: item.rewardEligible ?? item.countsForLoyalty,
      is_active: item.isActive,
    };

    if (isUuid(item.id)) {
      const { data, error } = await supabase
        .from("menu_items")
        .update(payload)
        .eq("id", item.id)
        .select(
          "id, business_id, category_id, name, description, price_paise, image_url, is_veg, counts_for_loyalty, reward_eligible, is_active",
        )
        .single();
      throwIfError(error);
      if (!data) throw new Error("We couldn't save this menu item.");
      return mapItemRow(data);
    }

    const { data, error } = await supabase
      .from("menu_items")
      .insert(payload)
      .select(
        "id, business_id, category_id, name, description, price_paise, image_url, is_veg, counts_for_loyalty, reward_eligible, is_active",
      )
      .single();
    throwIfError(error);
    if (!data) throw new Error("We couldn't save this menu item.");
    return mapItemRow(data);
  },

  async toggleItemActive(itemId: string, isActive: boolean): Promise<MenuItem> {
    const { data, error } = await supabase
      .from("menu_items")
      .update({ is_active: isActive })
      .eq("id", itemId)
      .select(
        "id, business_id, category_id, name, description, price_paise, image_url, is_veg, counts_for_loyalty, reward_eligible, is_active",
      )
      .single();
    throwIfError(error);
    if (!data) throw new Error("We couldn't save this menu item.");
    return mapItemRow(data);
  },

  async saveCategory(category: Category): Promise<Category> {
    const payload = {
      business_id: category.businessId,
      name: category.name,
      sort_order: category.sort,
    };

    if (isUuid(category.id)) {
      const { data, error } = await supabase
        .from("categories")
        .update(payload)
        .eq("id", category.id)
        .select("id, business_id, name, sort_order")
        .single();
      throwIfError(error);
      if (!data) throw new Error("We couldn't save this category.");
      return { id: data.id, businessId: data.business_id, name: data.name, sort: data.sort_order };
    }

    const { data, error } = await supabase
      .from("categories")
      .insert(payload)
      .select("id, business_id, name, sort_order")
      .single();
    throwIfError(error);
    if (!data) throw new Error("We couldn't save this category.");
    return { id: data.id, businessId: data.business_id, name: data.name, sort: data.sort_order };
  },

  async deleteCategory(categoryId: string): Promise<void> {
    const { error } = await supabase.from("categories").delete().eq("id", categoryId);
    throwIfError(error);
  },

  /** Admin: today's availability page. */
  async getAvailability(outletId: string, date: string): Promise<DailyAvailability[]> {
    const { data, error } = await supabase
      .from("daily_availability")
      .select("outlet_id, item_id, business_id, date, is_available, is_sold_out")
      .eq("outlet_id", outletId)
      .eq("date", date);
    throwIfError(error);
    return (data ?? []).map((row) => ({
      outletId: row.outlet_id,
      itemId: row.item_id,
      businessId: row.business_id,
      date: row.date,
      isAvailable: row.is_available,
      isSoldOut: row.is_sold_out,
    }));
  },

  async saveAvailability(
    rows: DailyAvailability[],
    businessId = activeBusinessId(),
  ): Promise<DailyAvailability[]> {
    if (rows.length === 0) return rows;
    const payload = rows.map((row) => ({
      outlet_id: row.outletId,
      item_id: row.itemId,
      business_id: businessId,
      date: row.date,
      is_available: row.isAvailable,
      is_sold_out: row.isSoldOut,
    }));
    const { error } = await supabase
      .from("daily_availability")
      .upsert(payload, { onConflict: "outlet_id,item_id,date" });
    throwIfError(error);
    return rows;
  },
};

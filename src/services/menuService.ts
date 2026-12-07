import type {
  Business,
  Category,
  DailyAvailability,
  LoyaltySettings,
  MenuItem,
  Outlet,
} from "@/types";
import { db } from "@/mock/db";
import { todayISO } from "@/lib/helpers";
import { fail, withDelay, withMutation } from "./api";
import { activeBusinessId } from "./context";

export interface CustomerMenuItem extends MenuItem {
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
}

function availabilityFor(outletId: string, itemId: string, date: string): DailyAvailability | undefined {
  return db.availability.find(
    (a) => a.outletId === outletId && a.itemId === itemId && a.date === date,
  );
}

export const menuService = {
  /** Menu page (/m/:outletSlug) — only today's available items are returned. */
  async getMenu(outletSlug: string): Promise<CustomerMenu> {
    const outlet = db.outlets.find((o) => o.slug === outletSlug);
    await withDelay(null);
    if (!outlet) fail("We couldn't find this outlet. Please rescan the QR code.");

    const business = db.businesses.find((b) => b.id === outlet.businessId);
    if (!business) fail("This outlet is not linked to a business yet.");

    const date = todayISO();
    const categories = db.categories
      .filter((c) => c.businessId === business.id)
      .sort((a, b) => a.sort - b.sort);

    const baseItems = db.menuItems.filter((m) => m.businessId === business.id && m.isActive);

    // "Best seller today" = top 2 by units sold in the last 7 days.
    const ranked = [...baseItems].sort(
      (a, b) => (b.soldLast7Days ?? 0) - (a.soldLast7Days ?? 0),
    );
    const bestSellerIds = new Set(ranked.slice(0, 2).map((m) => m.id));

    const items: CustomerMenuItem[] = baseItems
      .map((item) => {
        const row = availabilityFor(outlet.id, item.id, date);
        return {
          ...item,
          isAvailableToday: row ? row.isAvailable : true,
          isSoldOut: row ? row.isSoldOut : false,
          isBestSeller: bestSellerIds.has(item.id),
        };
      })
      .filter((item) => item.isAvailableToday);

    const settings = db.businessSettings.find((s) => s.businessId === business.id);
    const acceptingOrders = Boolean(outlet.isOpen && settings?.acceptingOrders && !settings?.paused);

    return {
      business,
      outlet,
      categories,
      items,
      loyalty: { ...db.loyaltySettings },
      acceptingOrders,
      closedReason: acceptingOrders ? null : "This outlet isn't accepting orders right now.",
    };
  },

  /** Admin: menu items table. */
  async getItems(businessId = activeBusinessId()): Promise<MenuItem[]> {
    return withDelay(db.menuItems.filter((m) => m.businessId === businessId));
  },

  async getCategories(businessId = activeBusinessId()): Promise<Category[]> {
    return withDelay(
      db.categories.filter((c) => c.businessId === businessId).sort((a, b) => a.sort - b.sort),
    );
  },

  async saveItem(item: MenuItem): Promise<MenuItem> {
    await withMutation(null);
    const index = db.menuItems.findIndex((m) => m.id === item.id);
    if (index >= 0) db.menuItems[index] = { ...db.menuItems[index], ...item };
    else db.menuItems.push(item);
    return withMutation(item);
  },

  async toggleItemActive(itemId: string, isActive: boolean): Promise<MenuItem> {
    await withMutation(null);
    const item = db.menuItems.find((m) => m.id === itemId);
    if (!item) fail("That item no longer exists.");
    item.isActive = isActive;
    return withMutation(item);
  },

  async saveCategory(category: Category): Promise<Category> {
    await withMutation(null);
    const index = db.categories.findIndex((c) => c.id === category.id);
    if (index >= 0) db.categories[index] = { ...db.categories[index], ...category };
    else db.categories.push(category);
    return withMutation(category);
  },

  async deleteCategory(categoryId: string): Promise<void> {
    await withMutation(null);
    const index = db.categories.findIndex((c) => c.id === categoryId);
    if (index >= 0) db.categories.splice(index, 1);
    await withMutation(null);
  },

  /** Admin: today's availability page. */
  async getAvailability(outletId: string, date = todayISO()): Promise<DailyAvailability[]> {
    return withDelay(db.availability.filter((a) => a.outletId === outletId && a.date === date));
  },

  async saveAvailability(rows: DailyAvailability[]): Promise<DailyAvailability[]> {
    await withMutation(null);
    rows.forEach((row) => {
      const index = db.availability.findIndex(
        (a) => a.outletId === row.outletId && a.itemId === row.itemId && a.date === row.date,
      );
      if (index >= 0) db.availability[index] = { ...db.availability[index], ...row };
      else db.availability.push({ ...row });
    });
    return withMutation(rows);
  },
};

import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Building2,
  CalendarCheck,
  CreditCard,
  Gift,
  LayoutDashboard,
  Package,
  QrCode,
  Receipt,
  ScrollText,
  Settings,
  Users,
  UtensilsCrossed,
} from "lucide-react";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
}

export const OWNER_NAV: NavItem[] = [
  { label: "Dashboard", to: "/admin", icon: LayoutDashboard, end: true },
  { label: "Orders", to: "/admin/orders", icon: Receipt },
  { label: "Menu items", to: "/admin/menu", icon: UtensilsCrossed },
  { label: "Today's availability", to: "/admin/availability", icon: CalendarCheck },
  { label: "Loyalty settings", to: "/admin/loyalty", icon: Gift },
  { label: "Reports", to: "/admin/reports", icon: BarChart3 },
  { label: "QR codes", to: "/admin/qr", icon: QrCode },
  { label: "Staff", to: "/admin/staff", icon: Users },
  { label: "Business settings", to: "/admin/settings", icon: Settings },
];

export const SUPER_NAV: NavItem[] = [
  { label: "Platform dashboard", to: "/super", icon: LayoutDashboard, end: true },
  { label: "Businesses", to: "/super/businesses", icon: Building2 },
  { label: "Plans", to: "/super/plans", icon: Package },
  { label: "Subscriptions", to: "/super/subscriptions", icon: CreditCard },
  { label: "Audit logs", to: "/super/audit", icon: ScrollText },
];

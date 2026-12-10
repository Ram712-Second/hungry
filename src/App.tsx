import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { OrderAlertProvider } from "@/context/OrderAlertContext";
import { AdminLayout } from "@/components/shared/AdminLayout";
import { OrderAlertBanner } from "@/components/shared/OrderAlertBanner";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { ThemeProvider, useTheme } from "@/components/shared/ThemeProvider";
import { OWNER_NAV, SUPER_NAV } from "@/lib/nav";
import LegalPage from "@/pages/LegalPage";
import LoginPage from "@/pages/LoginPage";
import NotFoundPage from "@/pages/NotFoundPage";
import MenuPage from "@/pages/customer/MenuPage";
import CheckoutPage from "@/pages/customer/CheckoutPage";
import OrderStatusPage from "@/pages/customer/OrderStatusPage";
import RewardsPage from "@/pages/customer/RewardsPage";
import KitchenPage from "@/pages/kitchen/KitchenPage";
import DashboardPage from "@/pages/admin/DashboardPage";
import OrdersPage from "@/pages/admin/OrdersPage";
import MenuItemsPage from "@/pages/admin/MenuItemsPage";
import AvailabilityPage from "@/pages/admin/AvailabilityPage";
import LoyaltyPage from "@/pages/admin/LoyaltyPage";
import ReportsPage from "@/pages/admin/ReportsPage";
import QrCodesPage from "@/pages/admin/QrCodesPage";
import StaffPage from "@/pages/admin/StaffPage";
import BusinessSettingsPage from "@/pages/admin/BusinessSettingsPage";
import PlatformDashboardPage from "@/pages/super/PlatformDashboardPage";
import BusinessesPage from "@/pages/super/BusinessesPage";
import BusinessDetailPage from "@/pages/super/BusinessDetailPage";
import PlansPage from "@/pages/super/PlansPage";
import SubscriptionsPage from "@/pages/super/SubscriptionsPage";
import AuditLogsPage from "@/pages/super/AuditLogsPage";

function ThemedToaster() {
  const { mode } = useTheme();
  return <Toaster richColors closeButton position="top-center" theme={mode} />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CartProvider>
          <OrderAlertProvider>
            <Routes>
            {/* Customer (no login) — built in step 2 */}
            <Route path="/m/:outletSlug" element={<MenuPage />} />
            <Route path="/m/:outletSlug/checkout" element={<CheckoutPage />} />
            <Route path="/m/:outletSlug/order/:orderId" element={<OrderStatusPage />} />
            <Route path="/m/:outletSlug/rewards" element={<RewardsPage />} />

            {/* Auth */}
            <Route path="/login" element={<LoginPage />} />

            {/* Kitchen — built in step 3 */}
            <Route
              path="/kitchen"
              element={
                <RoleGuard allow={["staff", "owner"]}>
                  <KitchenPage />
                </RoleGuard>
              }
            />

            {/* Owner — steps 4 and 5 */}
            <Route
              path="/admin"
              element={
                <RoleGuard allow={["owner"]}>
                  <AdminLayout nav={OWNER_NAV} />
                </RoleGuard>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route path="orders" element={<OrdersPage />} />
              <Route path="menu" element={<MenuItemsPage />} />
              <Route path="availability" element={<AvailabilityPage />} />
              <Route path="loyalty" element={<LoyaltyPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="qr" element={<QrCodesPage />} />
              <Route path="staff" element={<StaffPage />} />
              <Route path="settings" element={<BusinessSettingsPage />} />
            </Route>

            {/* Superadmin — step 6 */}
            <Route
              path="/super"
              element={
                <RoleGuard allow={["superadmin"]}>
                  <AdminLayout nav={SUPER_NAV} />
                </RoleGuard>
              }
            >
              <Route index element={<PlatformDashboardPage />} />
              <Route path="businesses" element={<BusinessesPage />} />
              <Route path="businesses/:id" element={<BusinessDetailPage />} />
              <Route path="plans" element={<PlansPage />} />
              <Route path="subscriptions" element={<SubscriptionsPage />} />
              <Route path="audit" element={<AuditLogsPage />} />
            </Route>

            {/* Public */}
            <Route path="/terms" element={<LegalPage kind="terms" />} />
            <Route path="/privacy" element={<LegalPage kind="privacy" />} />
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="*" element={<NotFoundPage />} />
            </Routes>
            <ThemedToaster />
            <OrderAlertBanner />
          </OrderAlertProvider>
        </CartProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

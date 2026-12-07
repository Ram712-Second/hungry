import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/AuthContext";
import { CartProvider } from "@/context/CartContext";
import { AdminLayout } from "@/components/shared/AdminLayout";
import { RoleGuard } from "@/components/shared/RoleGuard";
import { ThemeProvider, useTheme } from "@/components/shared/ThemeProvider";
import { OWNER_NAV, SUPER_NAV } from "@/lib/nav";
import LegalPage from "@/pages/LegalPage";
import LoginPage from "@/pages/LoginPage";
import NotFoundPage from "@/pages/NotFoundPage";
import PlaceholderPage from "@/pages/PlaceholderPage";

/* Each screen below is replaced with its real page in the matching build step. */
const customer = (title: string, step: string, description: string) => (
  <PlaceholderPage title={title} description={description} step={step} />
);

function ThemedToaster() {
  const { mode } = useTheme();
  return <Toaster richColors closeButton position="top-center" theme={mode} />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CartProvider>
          <Routes>
            {/* Customer (no login) — built in step 2 */}
            <Route
              path="/m/:outletSlug"
              element={customer("Menu", "step 2", "The scan-to-order QR menu for this outlet.")}
            />
            <Route
              path="/m/:outletSlug/checkout"
              element={customer("Checkout", "step 2", "Order summary, phone number and dummy payment.")}
            />
            <Route
              path="/m/:outletSlug/order/:orderId"
              element={customer("Order status", "step 2", "Token number, live status and loyalty result.")}
            />
            <Route
              path="/m/:outletSlug/rewards"
              element={customer("My loyalty card", "step 2", "Stamp card, rewards and recent orders.")}
            />

            {/* Auth */}
            <Route path="/login" element={<LoginPage />} />

            {/* Kitchen — built in step 3 */}
            <Route
              path="/kitchen"
              element={
                <RoleGuard allow={["staff", "owner"]}>
                  {customer("Kitchen screen", "step 3", "New, Preparing and Ready columns for the outlet.")}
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
              <Route index element={customer("Dashboard", "step 4", "Today's numbers and quick actions.")} />
              <Route path="orders" element={customer("Orders", "step 4", "Search, filter and manage every order.")} />
              <Route path="menu" element={customer("Menu items", "step 4", "Items, categories, prices and photos.")} />
              <Route
                path="availability"
                element={customer("Today's availability", "step 4", "What is available and what has sold out.")}
              />
              <Route
                path="loyalty"
                element={customer("Loyalty settings", "step 5", "Target, daily cap, expiry and reward rules.")}
              />
              <Route
                path="reports"
                element={customer("Sales reports", "step 5", "Sales, rush hours and loyalty performance.")}
              />
              <Route path="qr" element={customer("QR codes", "step 5", "Printable QR codes for each outlet.")} />
              <Route path="staff" element={customer("Staff", "step 5", "Team members, roles and access.")} />
              <Route
                path="settings"
                element={customer("Business settings", "step 5", "Branding, ordering, payments and notifications.")}
              />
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
              <Route index element={customer("Platform dashboard", "step 6", "Platform-wide sales and activity.")} />
              <Route
                path="businesses"
                element={customer("Businesses", "step 6", "Every business, its plan and its status.")}
              />
              <Route
                path="businesses/:id"
                element={customer("Business detail", "step 6", "Overview, plan, features and activity.")}
              />
              <Route path="plans" element={customer("Plans", "step 6", "Free, Basic and Pro plans.")} />
              <Route
                path="subscriptions"
                element={customer("Subscriptions", "step 6", "Renewals, trials and overdue accounts.")}
              />
              <Route path="audit" element={customer("Audit logs", "step 6", "Who changed what and when.")} />
            </Route>

            {/* Public */}
            <Route path="/terms" element={<LegalPage kind="terms" />} />
            <Route path="/privacy" element={<LegalPage kind="privacy" />} />
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          <ThemedToaster />
        </CartProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

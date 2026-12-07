import type { ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import type { StaffRole } from "@/types";
import { useAuth } from "@/context/AuthContext";
import { AccessDenied, FullPageLoader } from "./AccessDenied";

interface RoleGuardProps {
  /** Roles allowed to open the wrapped routes. */
  allow: StaffRole[];
  children: ReactNode;
}

/**
 * Protects routes by role:
 *  - not signed in  → redirected to /login
 *  - wrong role     → "Access denied" screen
 */
export function RoleGuard({ allow, children }: RoleGuardProps) {
  const { session, initializing, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (initializing) return <FullPageLoader label="Checking your session…" />;

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!allow.includes(session.role)) {
    return (
      <AccessDenied
        role={session.role}
        onSignOut={() => {
          void logout().then(() => navigate("/login", { replace: true }));
        }}
        onGoHome={() => navigate(session.role === "superadmin" ? "/super" : session.role === "staff" ? "/kitchen" : "/admin", { replace: true })}
      />
    );
  }

  return <>{children}</>;
}

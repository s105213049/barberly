import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/components/AuthProvider";
import { useProfile } from "@/lib/profile";
import { homeForRole } from "@/lib/account";

/**
 * Signed-in accounts whose profiles.role is 'admin'. Everyone else goes to their own home.
 * UX only: RLS and the admin-guarded RPCs are what actually protect payouts and bank fields.
 */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { data: profile, isPending, isError } = useProfile();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (isPending) return null;
  if (isError || profile?.role !== "admin")
    return <Navigate to={homeForRole(profile?.role)} replace />;
  return <>{children}</>;
}

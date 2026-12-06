import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/components/AuthProvider";

/** Client-side guard: sends signed-out visitors to /login (replaces the old _authenticated route). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

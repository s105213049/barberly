import type { ReactNode } from "react";
import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { LogIn, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/lib/profile";
import { accountPresentation } from "@/lib/account";

/**
 * Header + footer for app pages. Works signed in or out (the barber pages are public).
 * Shop accounts get the shop navigation, the admin gets the payouts link, everyone else gets the
 * customer navigation.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { data: profile } = useProfile();
  const presentation = accountPresentation(profile ?? {});
  const isAdmin = profile?.role === "admin";
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setBusy(true);
    setError("");
    await queryClient.cancelQueries();
    queryClient.clear();
    const { error: failure } = await supabase.auth.signOut();
    if (failure) {
      setError(failure.message);
      setBusy(false);
      return;
    }
    navigate("/login", { replace: true });
  }

  return (
    <div className="page-width">
      <header className="site-header shell-header">
        <Link to="/" className="wordmark">
          Barberly.
        </Link>
        {presentation.isBarber ? (
          <nav className="dash-nav" aria-label="Shop">
            <NavLink to="/shop" end>
              Shop setup
            </NavLink>
            <NavLink to="/shop/bookings">Services & slots</NavLink>
            <NavLink to="/shop/earnings">Earnings</NavLink>
          </nav>
        ) : isAdmin ? (
          <nav className="dash-nav customer-nav" aria-label="Admin">
            <NavLink to="/admin/payouts">Payouts</NavLink>
            <NavLink to="/barbers">Find a barber</NavLink>
          </nav>
        ) : (
          <nav className="dash-nav customer-nav" aria-label="Customer">
            <NavLink to="/barbers">Find a barber</NavLink>
            {user && <NavLink to="/bookings">My bookings</NavLink>}
          </nav>
        )}
        {user ? (
          <div className="shell-account flex items-center gap-3 text-xs">
            <span className="break-all">{profile?.display_name?.trim() || user.email}</span>
            {(presentation.tag || isAdmin) && (
              <span className="rounded-full bg-secondary px-3 py-1 text-[10px]">
                {presentation.tag ?? "admin"}
              </span>
            )}
            <Button variant="pill" onClick={signOut} disabled={busy}>
              <LogOut />
              Sign Out
            </Button>
          </div>
        ) : (
          !loading && (
            <Button asChild variant="pill">
              <Link to={`/login?next=${encodeURIComponent(location.pathname)}`}>
                <LogIn />
                Sign in
              </Link>
            </Button>
          )
        )}
      </header>
      {error && (
        <p role="alert" className="text-center text-xs text-destructive">
          {error}
        </p>
      )}
      {children}
      <footer className="site-footer">
        <span className="wordmark">Barberly.</span>
        <span>© 2026 Barberly</span>
      </footer>
    </div>
  );
}

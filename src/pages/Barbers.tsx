import { Link, useNavigate } from "react-router-dom";
import { usePageMeta } from "@/lib/page-meta";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LogOut, Scissors, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useSignedInUser } from "@/components/AuthProvider";
import { accountPresentation } from "@/lib/account";
export default function Barbers() {
  usePageMeta(
    "Your account — Barberly",
    "Your Barberly account. A home for your next good hair day.",
    { noindex: true },
  );
  const user = useSignedInUser();
  const presentation = accountPresentation(user.user_metadata);
  const navigate = useNavigate();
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
        <div className="shell-account flex items-center gap-3 text-xs">
          <span className="break-all">Hi {user.email}</span>
          {presentation.tag && (
            <span className="rounded-full bg-secondary px-3 py-1 text-[10px]">
              {presentation.tag}
            </span>
          )}
          <Button variant="pill" onClick={signOut} disabled={busy}>
            <LogOut />
            Sign Out
          </Button>
        </div>
      </header>
      <main className="shell-content fade-in">
        <span className="rounded-full bg-secondary p-5">
          {presentation.isBarber ? (
            <Scissors size={32} strokeWidth={1.3} />
          ) : (
            <Sparkles size={32} strokeWidth={1.3} />
          )}
        </span>
        <span className="eyebrow mt-8">A fresh beginning</span>
        <h1>{presentation.title}</h1>
        <p>{presentation.message}</p>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </main>
      <footer className="site-footer">
        <span className="wordmark">Barberly.</span>
        <span>© 2026 Barberly</span>
      </footer>
    </div>
  );
}

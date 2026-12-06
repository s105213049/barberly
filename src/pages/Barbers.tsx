import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { LoaderCircle, Scissors, Sparkles, Store } from "lucide-react";
import { usePageMeta } from "@/lib/page-meta";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/AppShell";
import { useSignedInUser } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { accountPresentation } from "@/lib/account";
import { useProfile, useRefreshProfile } from "@/lib/profile";
import { errorMessage } from "@/lib/shop";

export default function Barbers() {
  usePageMeta(
    "Your account — Barberly",
    "Your Barberly account. A home for your next good hair day.",
    { noindex: true },
  );
  const user = useSignedInUser();
  const { data: profile, isPending } = useProfile();
  const refreshProfile = useRefreshProfile();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const presentation = accountPresentation(profile ?? {});

  if (!isPending && profile?.role === "shop") return <Navigate to="/shop" replace />;

  async function becomeShop() {
    setBusy(true);
    setError("");
    // RLS + the guard_profile_role trigger only allow customer -> shop on your own row.
    const { error: failure } = await supabase
      .from("profiles")
      .update({ role: "shop" })
      .eq("id", user.id);
    if (failure) {
      setError(errorMessage(failure));
      setBusy(false);
      return;
    }
    await refreshProfile();
    navigate("/shop", { replace: true });
  }

  return (
    <AppShell>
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
        {profile?.role === "customer" && (
          <Button variant="pill" className="mt-8 h-12 px-6" onClick={becomeShop} disabled={busy}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Store />}
            Become a shop
          </Button>
        )}
        {error && (
          <p role="alert" className="mt-4 !text-destructive">
            {error}
          </p>
        )}
      </main>
    </AppShell>
  );
}

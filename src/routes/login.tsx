import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Eye,
  EyeOff,
  LoaderCircle,
  Scissors,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { signUpOptions, type AccountKind } from "@/lib/account";
import woman from "@/assets/woman.jpg.asset.json";
export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in or join — Barberly" },
      {
        name: "description",
        content:
          "Join Barberly as a customer or barber. Sign in to your account with email and password.",
      },
      { property: "og:title", content: "Sign in or join — Barberly" },
      {
        property: "og:description",
        content: "Your next good hair day starts here. Join the Barberly community.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Login,
});
function Login() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [signup, setSignup] = useState(false);
  const [role, setRole] = useState<AccountKind>("customer");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (user) void navigate({ to: "/barbers", replace: true });
  }, [user, navigate]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = signup
        ? await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: signUpOptions(role, window.location.origin),
          })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) {
        setError(result.error.message);
        return;
      }
      if (result.data.session) await navigate({ to: "/barbers", replace: true });
      else setNotice("Check your email to confirm your account.");
    } catch {
      setError("We couldn’t connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  function switchMode(value: boolean) {
    setSignup(value);
    setError("");
    setNotice("");
  }
  return (
    <div className="page-width auth-page">
      <header className="site-header">
        <Link to="/" className="wordmark">
          Barberly.
        </Link>
        <Button asChild variant="ghost" className="text-xs">
          <Link to="/">
            <ArrowLeft />
            Back home
          </Link>
        </Button>
      </header>
      <main className="auth-layout">
        <div className="auth-visual fade-in">
          <img src={woman.url} alt="Beautifully styled chestnut waves" />
        </div>
        <div className="auth-form fade-in">
          <span className="eyebrow">Your good hair era</span>
          <h1>{signup ? "Make yourself at home." : "Welcome back."}</h1>
          <p>
            {signup
              ? "A fresh start, a little confidence, and great hair."
              : "Your next good hair day is waiting for you."}
          </p>
          <div className="segmented" role="tablist" aria-label="Account access">
            <Button
              variant={!signup ? "tab" : "ghost"}
              role="tab"
              aria-selected={!signup}
              onClick={() => switchMode(false)}
            >
              Sign In
            </Button>
            <Button
              variant={signup ? "tab" : "ghost"}
              role="tab"
              aria-selected={signup}
              onClick={() => switchMode(true)}
            >
              Sign Up
            </Button>
          </div>
          <form onSubmit={submit}>
            {signup && (
              <div className="mb-6">
                <span className="text-xs font-medium">I’m joining as a</span>
                <div className="segmented !my-3" role="tablist" aria-label="Choose account type">
                  <Button
                    type="button"
                    role="tab"
                    aria-selected={role === "customer"}
                    variant={role === "customer" ? "tab" : "ghost"}
                    onClick={() => setRole("customer")}
                  >
                    <UserRound />
                    Customer
                  </Button>
                  <Button
                    type="button"
                    role="tab"
                    aria-selected={role === "shop"}
                    variant={role === "shop" ? "tab" : "ghost"}
                    onClick={() => setRole("shop")}
                  >
                    <Scissors />
                    Barber
                  </Button>
                </div>
              </div>
            )}
            <label className="field">
              Email address
              <input
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="field">
              Password
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete={signup ? "new-password" : "current-password"}
                  placeholder={signup ? "At least 6 characters" : "Enter your password"}
                  minLength={6}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="!pr-12"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1 top-1.5"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </Button>
              </div>
            </label>
            {error && (
              <p role="alert" className="!text-destructive">
                {error}
              </p>
            )}
            {notice && <p role="status">{notice}</p>}
            <Button type="submit" variant="pill" className="mt-3 h-12 w-full" disabled={busy}>
              {busy ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <>
                  {signup ? "Create account" : "Sign in"}
                  <ArrowUpRight />
                </>
              )}
            </Button>
          </form>
          <p className="mt-6 text-center">
            {signup ? "Already part of the community?" : "New to Barberly?"}{" "}
            <Button variant="link" className="px-1 text-xs" onClick={() => switchMode(!signup)}>
              {signup ? "Sign in" : "Join us"}
            </Button>
          </p>
        </div>
      </main>
      <footer className="site-footer">
        <span>© 2026 Barberly</span>
        <span>Good hair. Good company.</span>
      </footer>
    </div>
  );
}

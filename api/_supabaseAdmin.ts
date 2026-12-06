import { createClient } from "@supabase/supabase-js";

// Server-only Supabase client with the service-role (secret) key: writes past RLS.
// Used by the Stripe checkout + webhook functions. NEVER import this from src/ (browser code).
const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "").trim();
const key = (process.env.SUPABASE_SECRET_KEY ?? "").trim();

// New-format sb_secret_ keys are opaque strings, not JWTs: send them as the apikey header only.
const apikeyFetch: typeof fetch = (input, init) => {
  const headers = new Headers(init?.headers);
  if (headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
  headers.set("apikey", key);
  return fetch(input, { ...init, headers });
};

export const supabaseAdmin = createClient(url, key, {
  global: { fetch: apikeyFetch },
  auth: { persistSession: false, autoRefreshToken: false },
});

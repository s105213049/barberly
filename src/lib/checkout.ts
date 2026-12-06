import { supabase } from "@/integrations/supabase/client";

/**
 * Ask our server for a Stripe Checkout page for one of my pending_payment bookings, then go there.
 * The server reads the price from the booking itself; the browser only sends the booking id.
 * Resolves only if it could not redirect (throws with a readable message).
 */
export async function startCheckout(bookingId: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Please sign in again to pay.");
  const response = await fetch("/api/bookings/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ booking_id: bookingId }),
  });
  const body = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!response.ok || !body.url) {
    throw new Error(body.error ?? "Could not start the payment. Please try again.");
  }
  window.location.assign(body.url);
}

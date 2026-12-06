import Stripe from "stripe";
import { supabaseAdmin } from "../_supabaseAdmin.js";
import type { ApiRequest, ApiResponse } from "../_http.js";

// POST /api/bookings/checkout  { booking_id }  (Authorization: Bearer <customer access token>)
// Builds a dynamic Stripe Checkout Session for one of the caller's own pending_payment bookings.
// The price comes from the booking's snapshot in the database, never from the client.
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "");

// Stripe's true zero-decimal currencies. TWD is NOT one of them (2-decimal in Stripe), so ×100.
// platform_settings.currency_minor_units is a display setting and is deliberately not used here.
const ZERO_DECIMAL = new Set([
  "bif",
  "clp",
  "djf",
  "gnf",
  "jpy",
  "kmf",
  "krw",
  "mga",
  "pyg",
  "rwf",
  "ugx",
  "vnd",
  "vuv",
  "xaf",
  "xof",
  "xpf",
]);

type BookingForCheckout = {
  id: string;
  customer_id: string;
  status: string;
  price: number;
  services: { name: string; barber_id: string; barbers: { name: string } | null } | null;
};

function siteOrigin(req: ApiRequest): string {
  const host = (req.headers["x-forwarded-host"] as string | undefined) ?? req.headers.host;
  return `https://${host}`;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });

  const token = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = token ? await supabaseAdmin.auth.getUser(token) : { data: { user: null } };
  if (!auth.user) return res.status(401).json({ error: "please sign in again" });

  const body = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) as {
    booking_id?: unknown;
  };
  const bookingId = typeof body?.booking_id === "string" ? body.booking_id : "";
  if (!bookingId) return res.status(400).json({ error: "booking_id is required" });

  // bookings has no barber_id / start_slot_id: the barber is reached through the service.
  const { data, error } = await supabaseAdmin
    .from("bookings")
    .select("id, customer_id, status, price, services(name, barber_id, barbers(name))")
    .eq("id", bookingId)
    .maybeSingle();
  if (error) return res.status(500).json({ error: "could not load the booking" });
  const booking = data as BookingForCheckout | null;
  if (!booking || booking.customer_id !== auth.user.id) {
    return res.status(404).json({ error: "booking not found" });
  }
  if (booking.status !== "pending_payment" || !booking.services) {
    return res.status(400).json({ error: "this booking is not waiting for payment" });
  }

  const { data: cfg } = await supabaseAdmin.from("platform_settings").select("currency").single();
  const currency = String(cfg?.currency ?? "twd").toLowerCase();
  const unitAmount = booking.price * (ZERO_DECIMAL.has(currency) ? 1 : 100); // NT$300 -> 30000

  const origin = siteOrigin(req);
  const barberName = booking.services.barbers?.name ?? "your barber";
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency,
            product_data: { name: `${booking.services.name} @ ${barberName}` },
            unit_amount: unitAmount,
          },
          quantity: 1,
        },
      ],
      metadata: { booking_id: booking.id, customer_id: booking.customer_id },
      client_reference_id: booking.id,
      customer_email: auth.user.email,
      success_url: `${origin}/bookings/success?booking_id=${booking.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/barbers/${booking.services.barber_id}?payment=cancelled`,
    });
    return res.status(200).json({ url: session.url });
  } catch (err) {
    console.error("[checkout] stripe error", err);
    return res.status(502).json({ error: "Stripe could not start the payment" });
  }
}

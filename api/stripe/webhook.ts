import Stripe from "stripe";
import { supabaseAdmin } from "../_supabaseAdmin.js";
import type { ApiRequest, ApiResponse } from "../_http.js";

// POST /api/stripe/webhook — the ONLY place a booking becomes paid.
// Raw-body signature verify; idempotent via the pending_payment status guard
// (plus the UNIQUE bookings.stripe_payment_intent_id backstop). No split, no ledger row.
export const config = { api: { bodyParser: false } };

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "");

async function rawBody(req: ApiRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req)
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks);
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });

  const buf = await rawBody(req);
  const sig = req.headers["stripe-signature"];
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      buf,
      String(sig ?? ""),
      process.env.STRIPE_WEBHOOK_SECRET ?? "",
    );
  } catch {
    return res.status(400).json({ error: "signature verification failed" });
  }

  if (event.type !== "checkout.session.completed") return res.status(200).json({ received: true });
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.payment_status !== "paid") return res.status(200).json({ received: true });

  const bookingId = session.metadata?.["booking_id"];
  if (!bookingId) return res.status(400).json({ error: "missing booking_id metadata" });

  const paymentIntent =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : (session.payment_intent?.id ?? null);

  // First to pay wins: only a still-pending_payment booking flips; a re-delivery matches 0 rows.
  const { data, error } = await supabaseAdmin
    .from("bookings")
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      stripe_payment_intent_id: paymentIntent,
    })
    .eq("id", bookingId)
    .eq("status", "pending_payment")
    .select("id");

  if (error) {
    if (error.code === "23505") return res.status(200).json({ received: true, duplicate: true });
    console.error("[webhook] booking update failed", error);
    return res.status(500).json({ error: "booking update failed" }); // Stripe will retry
  }
  if (!data?.length)
    console.warn(`[webhook] booking ${bookingId} was not pending_payment; nothing flipped`);
  return res.status(200).json({ received: true });
}

import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CircleCheck, LoaderCircle } from "lucide-react";
import { usePageMeta } from "@/lib/page-meta";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { formatDay, formatTime } from "@/lib/booking";
import { errMessage } from "@/lib/errors";

/**
 * /bookings/success?booking_id=… — Stripe sends the customer here after paying.
 * This page only READS the booking (polling until the webhook has marked it paid).
 * It never writes: the Stripe webhook is the only thing that confirms a booking.
 */
export default function BookingSuccess() {
  usePageMeta("Payment received — Barberly", "Your Barberly booking payment.", { noindex: true });
  const [params] = useSearchParams();
  const bookingId = params.get("booking_id") ?? "";
  const { data: booking, error } = useQuery({
    queryKey: ["booking_status", bookingId],
    enabled: Boolean(bookingId),
    queryFn: async () => {
      const { data, error: failure } = await supabase
        .from("bookings_with_start")
        .select("id, status, starts_at, services(name, barbers(name))")
        .eq("id", bookingId)
        .maybeSingle();
      if (failure) throw failure;
      return data;
    },
    refetchInterval: (query) => (query.state.data?.status === "pending_payment" ? 1500 : false),
  });

  const paid = booking?.status === "paid";
  const service = booking?.services as { name: string; barbers: { name: string } | null } | null;

  return (
    <AppShell>
      <main className="dash fade-in">
        <section className="dash-card text-center">
          {!bookingId && <p className="dash-note">No booking to show.</p>}
          {error && <p className="dash-error">{errMessage(error)}</p>}
          {bookingId && !error && booking === null && (
            <p className="dash-note">We couldn’t find this booking on your account.</p>
          )}
          {booking && !paid && booking.status === "pending_payment" && (
            <>
              <LoaderCircle className="mx-auto animate-spin" />
              <h1 className="mt-4">Processing your payment…</h1>
              <p className="dash-note">
                This usually takes a few seconds. You can leave this page; the booking is confirmed
                as soon as Stripe tells us the payment went through.
              </p>
            </>
          )}
          {booking && booking.status === "cancelled" && (
            <p className="dash-note">This booking was cancelled.</p>
          )}
          {paid && (
            <>
              <CircleCheck className="mx-auto" size={40} />
              <span className="eyebrow mt-4 block">Booking confirmed</span>
              <h1>You’re booked!</h1>
              <p className="dash-note">
                {service?.name ?? "Your service"}
                {service?.barbers ? ` with ${service.barbers.name}` : ""}
                {booking.starts_at
                  ? `, ${formatDay(booking.starts_at)} at ${formatTime(booking.starts_at)}`
                  : ""}
                . Payment received.
              </p>
            </>
          )}
          <Button asChild variant="pill" className="mt-6">
            <Link to="/bookings">My bookings</Link>
          </Button>
        </section>
      </main>
    </AppShell>
  );
}

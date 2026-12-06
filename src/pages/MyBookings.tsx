import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarX, CreditCard, LoaderCircle, MapPin } from "lucide-react";
import { toast } from "sonner";
import { usePageMeta } from "@/lib/page-meta";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/AppShell";
import { useSignedInUser } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import { DISPLAY_TZ, formatDay, formatTime, STATUS_LABEL, type BookingRow } from "@/lib/booking";
import { startCheckout } from "@/lib/checkout";
import { errMessage } from "@/lib/errors";
import { DEFAULT_SETTINGS, formatMoney, usePlatformSettings } from "@/lib/shop";

/** /bookings — the signed-in customer's own bookings (RLS: customer_id = auth.uid()). */
export default function MyBookings() {
  usePageMeta("My bookings — Barberly", "Your Barberly bookings.", { noindex: true });
  const user = useSignedInUser();
  const queryClient = useQueryClient();
  const { data: settings = DEFAULT_SETTINGS } = usePlatformSettings();
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const {
    data: bookings,
    isPending,
    error,
  } = useQuery({
    queryKey: ["my_bookings", user.id],
    queryFn: async (): Promise<BookingRow[]> => {
      const { data, error: failure } = await supabase
        .from("bookings_with_start")
        .select("*, services(name, category, required_slots, barbers(id, name, address))")
        .eq("customer_id", user.id)
        .order("starts_at", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false });
      if (failure) throw failure;
      return data as BookingRow[];
    },
  });

  async function pay(id: string) {
    setPaying(id);
    try {
      await startCheckout(id); // leaves the page for checkout.stripe.com
    } catch (err) {
      setPaying(null);
      toast.error(errMessage(err, "Could not start the payment."));
    }
  }

  async function cancel(id: string) {
    setCancelling(id);
    // Only the status changes; the trg_free_slots_on_cancel trigger frees the held slots.
    const { error: failure } = await supabase
      .from("bookings")
      .update({ status: "cancelled" })
      .eq("id", id);
    setCancelling(null);
    if (failure) {
      toast.error(errMessage(failure, "Could not cancel the booking."));
      return;
    }
    toast.success("Booking cancelled. The time is free for others again.");
    await queryClient.invalidateQueries({ queryKey: ["my_bookings"] });
    void queryClient.invalidateQueries({ queryKey: ["free_slots"] });
  }

  return (
    <AppShell>
      <main className="dash fade-in">
        <div className="dash-intro">
          <span className="eyebrow">Your chair</span>
          <h1>My bookings</h1>
          <p>Every time you’ve reserved. Times are shown in {DISPLAY_TZ}.</p>
        </div>
        {isPending && <LoaderCircle className="mx-auto animate-spin" />}
        {error && <p className="dash-error">{errMessage(error)}</p>}
        {bookings && bookings.length === 0 && (
          <section className="dash-card text-center">
            <p className="dash-note">You haven’t booked anything yet.</p>
            <Button asChild variant="pill" className="mt-4">
              <Link to="/barbers">Find a barber</Link>
            </Button>
          </section>
        )}
        {bookings && bookings.length > 0 && (
          <section className="dash-card my-bookings">
            {bookings.map((b) => {
              const barber = b.services?.barbers;
              const live = b.status === "pending_payment";
              return (
                <article
                  key={b.id}
                  className={`my-booking${b.status === "cancelled" ? " is-cancelled" : ""}`}
                >
                  <div className="my-booking-main">
                    <span className={`dash-tag status-${b.status}`}>
                      {STATUS_LABEL[b.status ?? ""] ?? b.status}
                    </span>
                    <h3>
                      {b.services?.name ?? "Service"}
                      {barber && (
                        <>
                          {" "}
                          with <Link to={`/barbers/${barber.id}`}>{barber.name}</Link>
                        </>
                      )}
                    </h3>
                    <p className="dash-meta">
                      {b.starts_at && b.ends_at
                        ? `${formatDay(b.starts_at)} · ${formatTime(b.starts_at)}–${formatTime(b.ends_at)}`
                        : "Time released"}
                      {barber?.address && (
                        <>
                          {" · "}
                          <MapPin size={10} className="inline" /> {barber.address}
                        </>
                      )}
                    </p>
                  </div>
                  <div className="my-booking-side">
                    <strong>{formatMoney(b.price ?? 0, settings)}</strong>
                    {live && (
                      <Button
                        variant="pill"
                        className="h-8 px-3 text-[10px]"
                        onClick={() => b.id && pay(b.id)}
                        disabled={cancelling !== null || paying !== null}
                      >
                        {paying === b.id ? (
                          <LoaderCircle className="animate-spin" />
                        ) : (
                          <CreditCard />
                        )}
                        Pay now
                      </Button>
                    )}
                    {live && (
                      <Button
                        variant="chip"
                        className="h-8 px-3 text-[10px]"
                        onClick={() => b.id && cancel(b.id)}
                        disabled={cancelling !== null || paying !== null}
                      >
                        {cancelling === b.id ? (
                          <LoaderCircle className="animate-spin" />
                        ) : (
                          <CalendarX />
                        )}
                        Cancel
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </AppShell>
  );
}

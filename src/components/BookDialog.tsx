import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  DISPLAY_TZ,
  dayKey,
  formatDay,
  formatTime,
  freeSlotsKey,
  startRuns,
  type FreeSlot,
} from "@/lib/booking";
import { startCheckout } from "@/lib/checkout";
import { errMessage } from "@/lib/errors";
import { formatMoney, type PlatformSettings, type Service } from "@/lib/shop";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  barberId: string;
  barberName: string;
  services: Service[];
  freeSlots: FreeSlot[];
  settings: PlatformSettings;
};

/**
 * The Book pop-up: service -> date -> start time -> Confirm. Confirm calls create_booking
 * (1 pending_payment booking + N booking_slots rows in one transaction), then sends the customer to
 * Stripe Checkout for that booking. Only the Stripe webhook marks it paid.
 */
export function BookDialog({
  open,
  onOpenChange,
  barberId,
  barberName,
  services,
  freeSlots,
  settings,
}: Props) {
  const queryClient = useQueryClient();
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [startId, setStartId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setServiceId(services.length === 1 ? services[0]!.id : null);
    setDay(null);
    setStartId(null);
    setError("");
  }, [open, services]);

  const service = services.find((s) => s.id === serviceId) ?? null;
  const n = service?.required_slots ?? 0;
  const runs = useMemo(
    () => (service ? startRuns(freeSlots, n) : new Map()),
    [service, freeSlots, n],
  );

  // Only start times that have N free back-to-back slots are offered.
  const days = useMemo(() => {
    const map = new Map<string, FreeSlot[]>();
    for (const slot of freeSlots) {
      if (!runs.has(slot.id)) continue;
      const key = dayKey(slot.starts_at);
      map.set(key, [...(map.get(key) ?? []), slot]);
    }
    return map;
  }, [freeSlots, runs]);

  useEffect(() => {
    if (day && !days.has(day)) setDay(null);
    if (!day && days.size > 0) setDay([...days.keys()][0]!);
  }, [days, day]);
  useEffect(() => setStartId(null), [serviceId, day]);

  const run: FreeSlot[] = startId ? (runs.get(startId) ?? []) : [];
  const held = new Set(run.map((s) => s.id));
  const daySlots = day ? freeSlots.filter((s) => dayKey(s.starts_at) === day) : [];

  async function confirmBooking() {
    if (!service || !startId) return;
    setBusy(true);
    setError("");
    const { data: bookingId, error: failure } = await supabase.rpc("create_booking", {
      p_service_id: service.id,
      p_start_slot_id: startId,
    });
    await queryClient.invalidateQueries({ queryKey: freeSlotsKey(barberId) });
    if (failure || !bookingId) {
      setBusy(false);
      setError(errMessage(failure, "Could not complete the booking."));
      setStartId(null);
      return;
    }
    void queryClient.invalidateQueries({ queryKey: ["my_bookings"] });
    try {
      await startCheckout(bookingId); // leaves the page for checkout.stripe.com
    } catch (err) {
      setBusy(false);
      onOpenChange(false);
      toast.error("Payment did not start", {
        description: `${errMessage(err)} Your time (${formatDay(run[0]!.starts_at)} ${formatTime(
          run[0]!.starts_at,
        )}) is held as pending. Pay for it from My bookings.`,
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(value) => !busy && onOpenChange(value)}>
      <DialogContent className="book-dialog">
        <DialogHeader>
          <DialogTitle className="book-title">Book {barberName}</DialogTitle>
          <DialogDescription>
            Pick a service, then a day and a start time. Times are shown in {DISPLAY_TZ}.
          </DialogDescription>
        </DialogHeader>

        <section className="book-step">
          <h4>1 · Service</h4>
          <div className="book-options">
            {services.map((s) => (
              <button
                key={s.id}
                type="button"
                className="book-service"
                aria-pressed={s.id === serviceId}
                onClick={() => setServiceId(s.id)}
              >
                <span>
                  <strong>{s.name}</strong>
                  <small>
                    {s.category} · {s.required_slots * settings.slot_minutes} min
                  </small>
                </span>
                <span className="book-price">{formatMoney(s.price, settings)}</span>
              </button>
            ))}
          </div>
        </section>

        {service && (
          <section className="book-step">
            <h4>2 · Day</h4>
            {days.size === 0 ? (
              <p className="dash-note">
                No free times long enough for this service right now
                {n > 1 ? ` (it needs ${n} back-to-back slots)` : ""}.
              </p>
            ) : (
              <div className="book-options book-days">
                {[...days.entries()].map(([key, slots]) => (
                  <Button
                    key={key}
                    variant={key === day ? "selected" : "chip"}
                    className="h-8 px-3 text-[10px]"
                    onClick={() => setDay(key)}
                    aria-pressed={key === day}
                  >
                    {formatDay(slots[0]!.starts_at)}
                  </Button>
                ))}
              </div>
            )}
          </section>
        )}

        {service && day && days.has(day) && (
          <section className="book-step">
            <h4>3 · Start time</h4>
            {n > 1 && (
              <p className="dash-note">
                This service holds {n} back-to-back slots. Times without enough free time after them
                are not offered.
              </p>
            )}
            <div className="book-times">
              {daySlots.map((slot) => {
                const canStart = runs.has(slot.id);
                const inRun = held.has(slot.id);
                if (!canStart && !inRun) return null;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    className={`book-time${inRun ? " is-held" : ""}${slot.id === startId ? " is-start" : ""}`}
                    onClick={() => canStart && setStartId(slot.id)}
                    disabled={!canStart}
                    aria-pressed={slot.id === startId}
                  >
                    {formatTime(slot.starts_at)}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {service && run.length > 0 && (
          <div className="book-summary">
            <CalendarCheck size={16} />
            <span>
              Your booking: <strong>{formatDay(run[0]!.starts_at)}</strong>,{" "}
              <strong>
                {formatTime(run[0]!.starts_at)}–{formatTime(run[run.length - 1]!.ends_at)}
              </strong>
              {n > 1 && ` (holds ${n} slots)`}
            </span>
            <strong className="book-price">{formatMoney(service.price, settings)}</strong>
          </div>
        )}

        {error && (
          <p role="alert" className="dash-error">
            {error}
          </p>
        )}

        <DialogFooter className="book-footer">
          <Button variant="chip" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="pill" onClick={confirmBooking} disabled={!service || !startId || busy}>
            {busy && <LoaderCircle className="animate-spin" />}
            Confirm and pay
          </Button>
        </DialogFooter>
        <p className="book-fineprint">
          You pay securely on Stripe (test mode). The booking is confirmed once payment succeeds.
        </p>
      </DialogContent>
    </Dialog>
  );
}

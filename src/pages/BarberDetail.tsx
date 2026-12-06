import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, CalendarPlus, LoaderCircle, MapPin } from "lucide-react";
import { usePageMeta } from "@/lib/page-meta";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/AppShell";
import { BookDialog } from "@/components/BookDialog";
import { PhotoCarousel } from "@/components/PhotoCarousel";
import { useAuth } from "@/components/AuthProvider";
import { useProfile } from "@/lib/profile";
import {
  DISPLAY_TZ,
  dayKey,
  formatDay,
  formatTime,
  useBarberDetail,
  useFreeSlots,
  type FreeSlot,
} from "@/lib/booking";
import { errMessage } from "@/lib/errors";
import { DEFAULT_SETTINGS, formatMoney, usePlatformSettings } from "@/lib/shop";

/** /barbers/:id — public product-detail page for one barber, with the Book dialog. */
export default function BarberDetail() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { data: barber, isPending, error } = useBarberDetail(id);
  const { data: freeSlots = [] } = useFreeSlots(id);
  const { data: settings = DEFAULT_SETTINGS } = usePlatformSettings();
  const [open, setOpen] = useState(false);
  const [params, setParams] = useSearchParams();

  // Back from Stripe without paying: the booking stays pending_payment (holding the time).
  useEffect(() => {
    if (params.get("payment") !== "cancelled") return;
    toast("Payment not completed", {
      description: "Your time is held as pending. Pay or cancel it from My bookings.",
    });
    setParams({}, { replace: true });
  }, [params, setParams]);
  usePageMeta(
    barber ? `${barber.name} — Barberly` : "Barber — Barberly",
    barber?.intro ?? "See this barber's work and book a time.",
  );

  const byDay = useMemo(() => {
    const map = new Map<string, FreeSlot[]>();
    for (const slot of freeSlots) {
      const key = dayKey(slot.starts_at);
      map.set(key, [...(map.get(key) ?? []), slot]);
    }
    return [...map.values()];
  }, [freeSlots]);

  const isShop = profile?.role === "shop";

  function book() {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/barbers/${id}`)}`);
      return;
    }
    setOpen(true);
  }

  return (
    <AppShell>
      <main className="detail fade-in">
        <Link to="/barbers" className="detail-back">
          <ArrowLeft size={14} />
          All barbers
        </Link>
        {isPending && <LoaderCircle className="mx-auto animate-spin" />}
        {error && <p className="dash-error">{errMessage(error)}</p>}
        {!isPending && !error && !barber && (
          <section className="dash-card text-center">
            <p className="dash-note">This barber doesn’t exist or is no longer listed.</p>
          </section>
        )}
        {barber && (
          <>
            <div className="detail-top">
              <PhotoCarousel photos={barber.barber_photos} name={barber.name} />
              <div className="detail-info">
                <span className="eyebrow">Barber</span>
                <h1>{barber.name}</h1>
                {barber.address && (
                  <p className="detail-address">
                    <MapPin size={13} />
                    {barber.address}
                  </p>
                )}
                {barber.intro && <p className="detail-intro">{barber.intro}</p>}
                {barber.services.length > 0 && (
                  <p className="detail-from">
                    From{" "}
                    <strong>
                      {formatMoney(Math.min(...barber.services.map((s) => s.price)), settings)}
                    </strong>
                  </p>
                )}
                <Button
                  variant="pill"
                  className="detail-book"
                  onClick={book}
                  disabled={isShop || barber.services.length === 0}
                >
                  <CalendarPlus />
                  Book
                </Button>
                {isShop && (
                  <p className="dash-note">
                    Shop accounts can’t book. Sign in as a customer to book.
                  </p>
                )}
                {!user && <p className="dash-note">You’ll be asked to sign in before booking.</p>}
              </div>
            </div>

            <section className="dash-card">
              <h2>Services</h2>
              {barber.services.length === 0 ? (
                <p className="dash-note">No services listed yet.</p>
              ) : (
                <div className="detail-services">
                  {barber.services.map((s) => (
                    <div key={s.id} className="detail-service">
                      <span>
                        <strong>{s.name}</strong>
                        <small>
                          {s.category} · {s.required_slots} slot{s.required_slots === 1 ? "" : "s"}{" "}
                          ({s.required_slots * settings.slot_minutes} min)
                        </small>
                      </span>
                      <strong>{formatMoney(s.price, settings)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="dash-card">
              <div className="dash-card-head">
                <div>
                  <h2>Available times</h2>
                  <p>
                    Free {settings.slot_minutes}-minute slots, shown in {DISPLAY_TZ}. Press Book to
                    reserve one.
                  </p>
                </div>
              </div>
              {byDay.length === 0 ? (
                <p className="dash-note mt-4">No free times right now. Check back soon.</p>
              ) : (
                <div className="detail-days">
                  {byDay.map((slots) => (
                    <div key={slots[0]!.id} className="detail-day">
                      <h4>{formatDay(slots[0]!.starts_at)}</h4>
                      <div className="detail-chips">
                        {slots.map((slot) => (
                          <span key={slot.id} className="detail-chip">
                            {formatTime(slot.starts_at)}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <BookDialog
              open={open}
              onOpenChange={setOpen}
              barberId={barber.id}
              barberName={barber.name}
              services={barber.services}
              freeSlots={freeSlots}
              settings={settings}
            />
          </>
        )}
      </main>
    </AppShell>
  );
}

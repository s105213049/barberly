import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { CalendarPlus, Check, LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { usePageMeta } from "@/lib/page-meta";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/AppShell";
import { useSignedInUser } from "@/components/AuthProvider";
import { supabase } from "@/integrations/supabase/client";
import {
  buildSlots,
  DEFAULT_SETTINGS,
  errorMessage,
  formatMoney,
  localDateTime,
  SERVICE_CATEGORIES,
  useMyBarbers,
  usePlatformSettings,
  type PlatformSettings,
  type Service,
  type ServiceCategory,
  type Slot,
} from "@/lib/shop";

export default function ShopBookings() {
  usePageMeta("Services & slots — Barberly", "Edit services and publish bookable slots.", {
    noindex: true,
  });
  const user = useSignedInUser();
  const { data: barbers, isPending } = useMyBarbers(user.id);
  const { data: settings = DEFAULT_SETTINGS } = usePlatformSettings();
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    if (!barbers?.length) return;
    if (!selected || !barbers.some((b) => b.id === selected)) setSelected(barbers[0]!.id);
  }, [barbers, selected]);

  return (
    <AppShell>
      <main className="dash fade-in">
        <div className="dash-intro">
          <span className="eyebrow">Shop control room</span>
          <h1>Services & slots</h1>
          <p>
            Set each barber's menu and prices, then publish the times customers can book. Each slot
            is {settings.slot_minutes} minutes.
          </p>
        </div>
        {isPending && <LoaderCircle className="mx-auto animate-spin" />}
        {barbers && barbers.length === 0 && (
          <section className="dash-card text-center">
            <p className="dash-note">
              Add a barber first, then come back to set services and slots.
            </p>
            <Button asChild variant="pill" className="mt-4">
              <Link to="/shop">Go to shop setup</Link>
            </Button>
          </section>
        )}
        {barbers && barbers.length > 0 && (
          <>
            <div className="dash-tabs" role="tablist" aria-label="Barber">
              {barbers.map((barber) => (
                <Button
                  key={barber.id}
                  role="tab"
                  aria-selected={selected === barber.id}
                  variant={selected === barber.id ? "selected" : "chip"}
                  onClick={() => setSelected(barber.id)}
                >
                  {barber.name}
                </Button>
              ))}
            </div>
            {selected && (
              <>
                <ServicesEditor barberId={selected} settings={settings} />
                <SlotPublisher barberId={selected} settings={settings} />
              </>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}

/* ---------------- Services ---------------- */

type ServiceValues = {
  name: string;
  category: ServiceCategory;
  price: number;
  required_slots: number;
};

function ServicesEditor({ barberId, settings }: { barberId: string; settings: PlatformSettings }) {
  const queryClient = useQueryClient();
  const key = ["services", barberId];
  const { data: services } = useQuery({
    queryKey: key,
    queryFn: async (): Promise<Service[]> => {
      const { data, error } = await supabase
        .from("services")
        .select("*")
        .eq("barber_id", barberId)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });

  async function remove(service: Service) {
    if (!window.confirm(`Delete "${service.name}"?`)) return;
    setError("");
    const { error: failure } = await supabase.from("services").delete().eq("id", service.id);
    if (failure) setError(errorMessage(failure));
    await refresh();
  }

  return (
    <section className="dash-card">
      <div className="dash-card-head">
        <div>
          <h2>Services & prices</h2>
          <p>
            Prices are whole {settings.currency.toUpperCase()} amounts. Slots needed is how many
            back-to-back {settings.slot_minutes}-minute slots the service takes.
          </p>
        </div>
      </div>
      {error && <p className="dash-error">{error}</p>}
      {services && services.length === 0 && !adding && (
        <p className="dash-note">No services yet.</p>
      )}
      <div className="dash-table" role="table">
        {services?.map((service) =>
          editing === service.id ? (
            <ServiceForm
              key={service.id}
              initial={service}
              settings={settings}
              submitLabel="Save"
              onCancel={() => setEditing(null)}
              onSubmit={async (values) => {
                const { error: failure } = await supabase
                  .from("services")
                  .update(values)
                  .eq("id", service.id);
                if (failure) return errorMessage(failure);
                setEditing(null);
                await refresh();
                return null;
              }}
            />
          ) : (
            <div key={service.id} className="dash-row" role="row">
              <span className="dash-row-main" role="cell">
                {service.name}
              </span>
              <span className="dash-tag" role="cell">
                {service.category}
              </span>
              <span role="cell">{formatMoney(service.price, settings)}</span>
              <span role="cell" className="dash-meta">
                {service.required_slots} × {settings.slot_minutes} min ={" "}
                {service.required_slots * settings.slot_minutes} min
              </span>
              <span className="flex gap-2" role="cell">
                <Button variant="chip" size="sm" onClick={() => setEditing(service.id)}>
                  <Pencil />
                  Edit
                </Button>
                <Button variant="chip" size="sm" onClick={() => void remove(service)}>
                  <Trash2 />
                  Delete
                </Button>
              </span>
            </div>
          ),
        )}
      </div>
      {adding ? (
        <ServiceForm
          settings={settings}
          submitLabel="Add service"
          onCancel={() => setAdding(false)}
          onSubmit={async (values) => {
            const { error: failure } = await supabase
              .from("services")
              .insert({ ...values, barber_id: barberId });
            if (failure) return errorMessage(failure);
            setAdding(false);
            await refresh();
            return null;
          }}
        />
      ) : (
        <Button variant="pill" className="mt-6" onClick={() => setAdding(true)}>
          <Plus />
          Add service
        </Button>
      )}
    </section>
  );
}

function ServiceForm({
  initial,
  settings,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Service;
  settings: PlatformSettings;
  submitLabel: string;
  onSubmit: (values: ServiceValues) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState<ServiceCategory>(
    (initial?.category as ServiceCategory | undefined) ?? "cut",
  );
  const [price, setPrice] = useState(initial ? String(initial.price) : "");
  const [slots, setSlots] = useState(initial ? String(initial.required_slots) : "1");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const priceValue = Number(price);
  const slotsValue = Number(slots);
  const valid =
    name.trim() !== "" &&
    price !== "" &&
    Number.isInteger(priceValue) &&
    priceValue >= 0 &&
    Number.isInteger(slotsValue) &&
    slotsValue >= 1;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError("");
    const failure = await onSubmit({
      name: name.trim(),
      category,
      price: priceValue, // whole currency units, never multiplied
      required_slots: slotsValue,
    });
    setBusy(false);
    if (failure) setError(failure);
  }

  return (
    <form onSubmit={submit} className="dash-form dash-subcard">
      <div className="dash-grid-4">
        <label className="field">
          Name *
          <input required value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          Category *
          <select value={category} onChange={(e) => setCategory(e.target.value as ServiceCategory)}>
            {SERVICE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Price ({settings.currency.toUpperCase()}) *
          <input
            required
            type="number"
            min={0}
            step={1}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="300"
          />
        </label>
        <label className="field">
          Slots needed *
          <input
            required
            type="number"
            min={1}
            step={1}
            value={slots}
            onChange={(e) => setSlots(e.target.value)}
          />
          <small>{Number.isInteger(slotsValue) ? slotsValue * settings.slot_minutes : 0} min</small>
        </label>
      </div>
      {error && (
        <p role="alert" className="dash-error">
          {error}
        </p>
      )}
      <div className="dash-actions">
        <Button type="button" variant="chip" onClick={onCancel}>
          <X />
          Cancel
        </Button>
        <Button type="submit" variant="pill" disabled={!valid || busy}>
          {busy ? <LoaderCircle className="animate-spin" /> : <Check />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

/* ---------------- Slots ---------------- */

function SlotPublisher({ barberId, settings }: { barberId: string; settings: PlatformSettings }) {
  const queryClient = useQueryClient();
  const key = ["bookable_slots", barberId];
  const { data: slots } = useQuery({
    queryKey: key,
    queryFn: async (): Promise<Slot[]> => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const { data, error } = await supabase
        .from("bookable_slots")
        .select("*")
        .eq("barber_id", barberId)
        .gte("starts_at", today.toISOString())
        .order("starts_at")
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"));
  const [from, setFrom] = useState("10:00");
  const [to, setTo] = useState("18:00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: key });

  const preview = useMemo(() => {
    if (!date || !from || !to) return [];
    return buildSlots(localDateTime(date, from), localDateTime(date, to), settings.slot_minutes);
  }, [date, from, to, settings.slot_minutes]);

  const overlaps = (start: string, end: string, ignoreId?: string) =>
    (slots ?? []).some(
      (s) =>
        s.id !== ignoreId &&
        new Date(s.starts_at) < new Date(end) &&
        new Date(s.ends_at) > new Date(start),
    );

  async function publish(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    const fresh = preview.filter((s) => !overlaps(s.starts_at, s.ends_at));
    if (fresh.length === 0) {
      setError(
        preview.length === 0
          ? `Pick a window of at least ${settings.slot_minutes} minutes.`
          : "Those times are already published.",
      );
      return;
    }
    setBusy(true);
    const { error: failure } = await supabase
      .from("bookable_slots")
      .insert(fresh.map((s) => ({ ...s, barber_id: barberId })));
    setBusy(false);
    if (failure) {
      setError(errorMessage(failure));
      return;
    }
    const skipped = preview.length - fresh.length;
    setNotice(
      `Published ${fresh.length} slot${fresh.length === 1 ? "" : "s"}` +
        (skipped ? ` (${skipped} already existed).` : "."),
    );
    await refresh();
  }

  async function removeSlots(ids: string[]) {
    if (ids.length === 0) return;
    setError("");
    setNotice("");
    const { error: failure } = await supabase.from("bookable_slots").delete().in("id", ids);
    if (failure) setError(errorMessage(failure));
    await refresh();
  }

  async function moveSlot(slot: Slot, time: string) {
    const start = localDateTime(format(new Date(slot.starts_at), "yyyy-MM-dd"), time);
    const end = new Date(start.getTime() + settings.slot_minutes * 60_000);
    if (overlaps(start.toISOString(), end.toISOString(), slot.id)) {
      setError("That time overlaps another slot.");
      return;
    }
    setError("");
    const { error: failure } = await supabase
      .from("bookable_slots")
      .update({ starts_at: start.toISOString(), ends_at: end.toISOString() })
      .eq("id", slot.id);
    if (failure) setError(errorMessage(failure));
    await refresh();
  }

  const byDay = useMemo(() => {
    const groups = new Map<string, Slot[]>();
    for (const slot of slots ?? []) {
      const day = format(new Date(slot.starts_at), "yyyy-MM-dd");
      groups.set(day, [...(groups.get(day) ?? []), slot]);
    }
    return [...groups.entries()];
  }, [slots]);

  return (
    <section className="dash-card">
      <div className="dash-card-head">
        <div>
          <h2>Bookable slots</h2>
          <p>
            Choose a day and opening hours. We split it into {settings.slot_minutes}-minute slots
            that customers can book.
          </p>
        </div>
      </div>
      <form onSubmit={publish} className="dash-form">
        <div className="dash-grid-4">
          <label className="field">
            Date
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            From
            <input type="time" required value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field">
            To
            <input type="time" required value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <div className="field">
            &nbsp;
            <Button type="submit" variant="pill" className="mt-[9px] h-12 w-full" disabled={busy}>
              {busy ? <LoaderCircle className="animate-spin" /> : <CalendarPlus />}
              Publish {preview.length || ""} slots
            </Button>
          </div>
        </div>
      </form>
      {error && (
        <p role="alert" className="dash-error">
          {error}
        </p>
      )}
      {notice && <p className="dash-saved">{notice}</p>}
      {slots && slots.length === 0 && <p className="dash-note">No upcoming slots yet.</p>}
      <div className="dash-stack">
        {byDay.map(([day, daySlots]) => (
          <div key={day} className="dash-day">
            <div className="dash-day-head">
              <strong>{format(new Date(daySlots[0]!.starts_at), "EEE, MMM d")}</strong>
              <span className="dash-meta">{daySlots.length} slots</span>
              <Button
                variant="chip"
                size="sm"
                onClick={() => {
                  if (window.confirm(`Delete all ${daySlots.length} slots on this day?`))
                    void removeSlots(daySlots.map((s) => s.id));
                }}
              >
                <Trash2 />
                Clear day
              </Button>
            </div>
            <div className="dash-slots">
              {daySlots.map((slot) => (
                <SlotChip
                  key={slot.id}
                  slot={slot}
                  onDelete={() => void removeSlots([slot.id])}
                  onMove={(time) => void moveSlot(slot, time)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function SlotChip({
  slot,
  onDelete,
  onMove,
}: {
  slot: Slot;
  onDelete: () => void;
  onMove: (time: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const start = format(new Date(slot.starts_at), "HH:mm");
  const [time, setTime] = useState(start);
  if (editing) {
    return (
      <span className="dash-slot">
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        <button
          type="button"
          title="Save time"
          onClick={() => {
            setEditing(false);
            if (time !== start) onMove(time);
          }}
        >
          <Check size={12} />
        </button>
        <button type="button" title="Cancel" onClick={() => setEditing(false)}>
          <X size={12} />
        </button>
      </span>
    );
  }
  return (
    <span className="dash-slot">
      {start}–{format(new Date(slot.ends_at), "HH:mm")}
      <button type="button" title="Change time" onClick={() => setEditing(true)}>
        <Pencil size={12} />
      </button>
      <button type="button" title="Delete slot" onClick={onDelete}>
        <X size={12} />
      </button>
    </span>
  );
}

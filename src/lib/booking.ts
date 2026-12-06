import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { photoUrl, type Barber, type BarberPhoto, type Service, type Slot } from "@/lib/shop";

export type FreeSlot = Pick<Slot, "id" | "starts_at" | "ends_at">;
export type BookingRow = Tables<"bookings_with_start"> & {
  services:
    | (Pick<Service, "name" | "category" | "required_slots"> & {
        barbers: Pick<Barber, "id" | "name" | "address"> | null;
      })
    | null;
};

export type DirectoryBarber = Barber & {
  services: Pick<Service, "id" | "category" | "price">[];
  barber_photos: Pick<BarberPhoto, "storage_path" | "is_featured" | "sort_order" | "created_at">[];
};

/** Featured photos first, then the shop's own order. */
export function sortPhotos<
  T extends Pick<BarberPhoto, "is_featured" | "sort_order" | "created_at">,
>(photos: T[]): T[] {
  return [...photos].sort(
    (a, b) =>
      Number(b.is_featured) - Number(a.is_featured) ||
      a.sort_order - b.sort_order ||
      a.created_at.localeCompare(b.created_at),
  );
}

/** Card photo: first featured photo, else the newest one, else null (placeholder). */
export function repPhoto(photos: DirectoryBarber["barber_photos"]): string | null {
  const featured = sortPhotos(photos.filter((p) => p.is_featured))[0];
  const newest = [...photos].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const pick = featured ?? newest;
  return pick ? photoUrl(pick.storage_path) : null;
}

export function useBarberDirectory() {
  return useQuery({
    queryKey: ["directory"],
    queryFn: async (): Promise<DirectoryBarber[]> => {
      const { data, error } = await supabase
        .from("barbers")
        .select(
          "*, services(id, category, price), barber_photos(storage_path, is_featured, sort_order, created_at)",
        )
        .order("created_at");
      if (error) throw error;
      return data as DirectoryBarber[];
    },
  });
}

export function useBarberDetail(id: string) {
  return useQuery({
    queryKey: ["barber", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("barbers")
        .select("*, services(*), barber_photos(*)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        ...data,
        services: [...data.services].sort(
          (a, b) => a.price - b.price || a.name.localeCompare(b.name),
        ),
        barber_photos: sortPhotos(data.barber_photos),
      };
    },
  });
}

export const freeSlotsKey = (barberId: string) => ["free_slots", barberId] as const;

/**
 * Future slots of one barber that no booking holds. Availability is derived, never stored:
 * a slot is free when no booking_slots row references it (anti-join; booking_slots is public-read).
 */
export function useFreeSlots(barberId: string) {
  return useQuery({
    queryKey: freeSlotsKey(barberId),
    queryFn: async (): Promise<FreeSlot[]> => {
      const { data, error } = await supabase
        .from("bookable_slots")
        .select("id, starts_at, ends_at, booking_slots(slot_id)")
        .eq("barber_id", barberId)
        .gt("starts_at", new Date().toISOString())
        .order("starts_at");
      if (error) throw error;
      return data
        .filter((slot) => slot.booking_slots.length === 0)
        .map(({ id, starts_at, ends_at }) => ({ id, starts_at, ends_at }));
    },
  });
}

/**
 * Start slots that have `n` free, back-to-back slots (each ends exactly where the next starts),
 * mapped to the run of slots the booking would hold.
 */
export function startRuns(free: FreeSlot[], n: number): Map<string, FreeSlot[]> {
  const runs = new Map<string, FreeSlot[]>();
  if (n < 1) return runs;
  for (let i = 0; i + n <= free.length; i++) {
    const run = free.slice(i, i + n);
    const contiguous = run.every(
      (slot, k) =>
        k === 0 || new Date(slot.starts_at).getTime() === new Date(run[k - 1]!.ends_at).getTime(),
    );
    if (contiguous) runs.set(run[0]!.id, run);
  }
  return runs;
}

/** All dates below are shown in the visitor's browser time zone, labelled with this name. */
export const DISPLAY_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** yyyy-mm-dd in the browser time zone (for grouping slots by day). */
export function dayKey(iso: string): string {
  const d = new Date(iso);
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(iso: string): string {
  return `${formatDay(iso)} · ${formatTime(iso)}`;
}

export const STATUS_LABEL: Record<string, string> = {
  pending_payment: "Pending payment",
  paid: "Paid",
  cancelled: "Cancelled",
};

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type PlatformSettings = Pick<
  Tables<"platform_settings">,
  "currency" | "currency_minor_units" | "slot_minutes"
>;
export type Barber = Tables<"barbers">;
export type Service = Tables<"services">;
export type Slot = Tables<"bookable_slots">;
export type BarberPhoto = Tables<"barber_photos">;

export const SERVICE_CATEGORIES = ["cut", "color", "perm", "beard"] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];

export const PHOTO_BUCKET = "barber-photos";

export const DEFAULT_SETTINGS: PlatformSettings = {
  currency: "twd",
  currency_minor_units: 0,
  slot_minutes: 30,
};

export function usePlatformSettings() {
  return useQuery({
    queryKey: ["platform_settings"],
    staleTime: Infinity,
    queryFn: async (): Promise<PlatformSettings> => {
      const { data, error } = await supabase
        .from("platform_settings")
        .select("currency, currency_minor_units, slot_minutes")
        .maybeSingle();
      if (error) throw error;
      return data ?? DEFAULT_SETTINGS;
    },
  });
}

/** Prices are stored as whole units of the platform currency (300 = NT$300). */
export function formatMoney(amount: number, settings: PlatformSettings = DEFAULT_SETTINGS) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: settings.currency.toUpperCase(),
    minimumFractionDigits: settings.currency_minor_units,
    maximumFractionDigits: settings.currency_minor_units,
  }).format(amount);
}

/**
 * Splits [start, end) into consecutive windows of `minutes`. A trailing piece
 * shorter than one slot is dropped, so every slot is exactly one unit long.
 */
export function buildSlots(start: Date, end: Date, minutes: number) {
  const slots: { starts_at: string; ends_at: string }[] = [];
  const step = minutes * 60_000;
  for (let t = start.getTime(); t + step <= end.getTime(); t += step) {
    slots.push({ starts_at: new Date(t).toISOString(), ends_at: new Date(t + step).toISOString() });
  }
  return slots;
}

/** Local date + "HH:MM" -> Date in the browser's time zone. */
export function localDateTime(date: string, time: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(y!, m! - 1, d!, hh!, mm!);
}

export function photoUrl(path: string) {
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

export function photoPath(barberId: string, file: File) {
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  return `${barberId}/${crypto.randomUUID()}.${ext || "jpg"}`;
}

export function errorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Something went wrong. Please try again.";
}

export function useMyBarbers(shopId: string) {
  return useQuery({
    queryKey: ["barbers", shopId],
    queryFn: async (): Promise<Barber[]> => {
      const { data, error } = await supabase
        .from("barbers")
        .select("*")
        .eq("shop_id", shopId)
        .order("created_at");
      if (error) throw error;
      return data;
    },
  });
}

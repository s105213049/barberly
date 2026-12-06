import type { Tables } from "@/integrations/supabase/types";
import { dayKey } from "@/lib/booking";

export type OwedRow = Tables<"owed_bookings">;
export type Payout = Tables<"payouts">;
export type PayoutStatus = "pending_transfer" | "transferred" | "cancelled";

export const PAYOUT_STATUS_LABEL: Record<string, string> = {
  pending_transfer: "Pending transfer",
  transferred: "Transferred",
  cancelled: "Cancelled",
};

export type Totals = { count: number; gross: number; platformCut: number; shopCut: number };

/** Sums whole-unit amounts of owed rows (no cents, no ×100). */
export function sumOwed(rows: Pick<OwedRow, "price" | "platform_cut" | "shop_cut">[]): Totals {
  return rows.reduce<Totals>(
    (t, r) => ({
      count: t.count + 1,
      gross: t.gross + (r.price ?? 0),
      platformCut: t.platformCut + (r.platform_cut ?? 0),
      shopCut: t.shopCut + (r.shop_cut ?? 0),
    }),
    { count: 0, gross: 0, platformCut: 0, shopCut: 0 },
  );
}

/** The same split the database uses: platform = round(price × pct), shop = the rest. */
export function splitPrice(price: number, pct: number) {
  const platformCut = Math.round(price * pct);
  return { platformCut, shopCut: price - platformCut };
}

/** yyyy-mm of a timestamp in the browser time zone. */
export function monthKey(iso: string): string {
  return dayKey(iso).slice(0, 7);
}

export type OwedFilter = {
  shopId: string; // "" = all shops
  customer: string; // matched against the customer label, case-insensitive
  from: string; // yyyy-mm-dd, inclusive, "" = open
  to: string; // yyyy-mm-dd, inclusive, "" = open
};

export const EMPTY_FILTER: OwedFilter = { shopId: "", customer: "", from: "", to: "" };

/** UI filters over the live owed list. They are plain WHERE-style checks, not a grouping. */
export function filterOwed(
  rows: OwedRow[],
  filter: OwedFilter,
  customerLabel: (id: string | null) => string,
): OwedRow[] {
  const needle = filter.customer.trim().toLowerCase();
  return rows.filter((r) => {
    if (filter.shopId && r.shop_id !== filter.shopId) return false;
    if (needle && !customerLabel(r.customer_id).toLowerCase().includes(needle)) return false;
    const day = r.paid_at ? dayKey(r.paid_at) : "";
    if (filter.from && day < filter.from) return false;
    if (filter.to && day > filter.to) return false;
    return true;
  });
}

/** Ids of one shop's owed bookings paid in the given yyyy-mm (the "select this month" helper). */
export function shopMonthIds(rows: OwedRow[], shopId: string, month: string): string[] {
  return rows
    .filter((r) => r.shop_id === shopId && r.paid_at && monthKey(r.paid_at) === month)
    .map((r) => r.booking_id!)
    .filter(Boolean);
}

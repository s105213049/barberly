import { describe, expect, it } from "vitest";
import {
  EMPTY_FILTER,
  filterOwed,
  shopMonthIds,
  splitPrice,
  sumOwed,
  type OwedRow,
} from "@/lib/payouts";

const row = (id: string, shop: string, paidAt: string, price: number): OwedRow => ({
  booking_id: id,
  shop_id: shop,
  shop_name: shop.toUpperCase(),
  barber_id: "b",
  barber_name: "dada",
  customer_id: `c-${id}`,
  paid_at: paidAt,
  price,
  platform_pct: 0.2,
  ...(() => {
    const s = splitPrice(price, 0.2);
    return { platform_cut: s.platformCut, shop_cut: s.shopCut };
  })(),
});

describe("Payout helpers", () => {
  it("splits so the two cuts always add back to the price", () => {
    expect(splitPrice(300, 0.2)).toEqual({ platformCut: 60, shopCut: 240 });
    const odd = splitPrice(333, 0.2);
    expect(odd.platformCut + odd.shopCut).toBe(333);
  });
  it("totals the checked rows", () => {
    const t = sumOwed([
      row("1", "a", "2026-12-01T10:00:00Z", 300),
      row("2", "a", "2026-12-02T10:00:00Z", 500),
    ]);
    expect(t).toEqual({ count: 2, gross: 800, platformCut: 160, shopCut: 640 });
  });
  it("filters by shop and paid date range", () => {
    const rows = [
      row("1", "a", "2026-11-15T04:00:00Z", 300),
      row("2", "b", "2026-12-02T04:00:00Z", 500),
    ];
    const label = () => "";
    expect(
      filterOwed(rows, { ...EMPTY_FILTER, shopId: "b" }, label).map((r) => r.booking_id),
    ).toEqual(["2"]);
    expect(filterOwed(rows, { ...EMPTY_FILTER, from: "2026-12-01" }, label)).toHaveLength(1);
  });
  it("selects one shop's owed bookings for a month", () => {
    const rows = [
      row("1", "a", "2026-12-05T04:00:00Z", 300),
      row("2", "a", "2026-11-05T04:00:00Z", 300),
      row("3", "b", "2026-12-05T04:00:00Z", 300),
    ];
    expect(shopMonthIds(rows, "a", "2026-12")).toEqual(["1"]);
  });
});

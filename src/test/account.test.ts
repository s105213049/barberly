import { describe, expect, it } from "vitest";
import { accountPresentation, homeForRole, signUpOptions } from "@/lib/account";
import { buildSlots, formatMoney } from "@/lib/shop";
import { payoutComplete } from "@/lib/profile";
import { filterBarbers } from "@/lib/barbers";
describe("Account type", () => {
  it("captures customer sign-up metadata", () =>
    expect(signUpOptions("customer", "https://example.com").data.role).toBe("customer"));
  it("captures Barber as shop sign-up metadata", () =>
    expect(signUpOptions("shop", "https://example.com").data.role).toBe("shop"));
  it("sends confirmation links to /login so the role redirect runs", () =>
    expect(signUpOptions("shop", "https://example.com").emailRedirectTo).toBe(
      "https://example.com/login",
    ));
  it("shows the shop tag only for shop accounts", () => {
    expect(accountPresentation({ role: "shop" }).tag).toBe("shop");
    expect(accountPresentation({ role: "customer" }).tag).toBeNull();
    expect(accountPresentation({ role: "admin" }).tag).toBeNull();
  });
  it("routes shop and customer to their own home", () => {
    expect(homeForRole("shop")).toBe("/shop");
    expect(homeForRole("customer")).toBe("/barbers");
    expect(homeForRole(undefined)).toBe("/barbers");
  });
  it("routes the admin to the payouts page", () =>
    expect(homeForRole("admin")).toBe("/admin/payouts"));
  it("treats onboarding as complete only with shop name and both bank fields", () => {
    const base = {
      display_name: "Downtown Cuts",
      bank_account_name: "Jo",
      bank_account_number: "123",
    };
    expect(payoutComplete(base as never)).toBe(true);
    expect(payoutComplete({ ...base, display_name: " " } as never)).toBe(false);
    expect(payoutComplete({ ...base, bank_account_number: null } as never)).toBe(false);
  });
});
describe("Marketplace filters", () => {
  it("filters barbers by their offered Beard service", () => {
    const results = filterBarbers("Beard", "");
    expect(results).toHaveLength(2);
    expect(results.map((x) => x.name)).toEqual(["Alex Morgan", "Marcus Reed"]);
  });
  it("searches featured barber names", () =>
    expect(filterBarbers("All", "Sophie").map((x) => x.name)).toEqual(["Sophie Laurent"]));
});
describe("Shop helpers", () => {
  it("splits opening hours into whole slots and drops a short tail", () => {
    const start = new Date("2026-12-07T10:00:00Z");
    const end = new Date("2026-12-07T11:45:00Z");
    const slots = buildSlots(start, end, 30);
    expect(slots).toHaveLength(3);
    expect(slots[0]).toEqual({
      starts_at: "2026-12-07T10:00:00.000Z",
      ends_at: "2026-12-07T10:30:00.000Z",
    });
    expect(slots[2]!.ends_at).toBe("2026-12-07T11:30:00.000Z");
  });
  it("formats whole-unit TWD prices without multiplying", () =>
    expect(formatMoney(300)).toBe("NT$300"));
});

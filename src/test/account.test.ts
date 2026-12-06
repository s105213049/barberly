import { describe, expect, it } from "vitest";
import { accountPresentation, signUpOptions } from "@/lib/account";
import { filterBarbers } from "@/lib/barbers";
describe("Account type", () => {
  it("captures customer sign-up metadata", () =>
    expect(signUpOptions("customer", "https://example.com").data.role).toBe("customer"));
  it("captures Barber as shop sign-up metadata", () =>
    expect(signUpOptions("shop", "https://example.com").data.role).toBe("shop"));
  it("shows barber tag only for shop accounts", () => {
    expect(accountPresentation({ role: "shop" }).tag).toBe("barber");
    expect(accountPresentation({ role: "customer" }).tag).toBeNull();
    expect(accountPresentation({ role: "admin" }).tag).toBeNull();
  });
  it("returns the customer milestone message", () =>
    expect(accountPresentation({ role: "customer" }).message).toBe(
      "Barbers near you are coming soon — browse & booking arrive in the next milestone.",
    ));
  it("returns the barber milestone message", () =>
    expect(accountPresentation({ role: "shop" }).message).toBe(
      "Your barber dashboard is coming soon — profile, services & schedule arrive in the next milestone.",
    ));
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

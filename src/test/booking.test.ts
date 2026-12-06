import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { startRuns, type FreeSlot } from "@/lib/booking";
import { afterLogin } from "@/lib/account";
import { errMessage } from "@/lib/errors";

const slot = (id: string, start: string, end: string): FreeSlot => ({
  id,
  starts_at: `2027-01-01T${start}:00Z`,
  ends_at: `2027-01-01T${end}:00Z`,
});

// 10:00, 10:30, 11:00 back to back; 11:30 is held (missing); 12:00 free.
const free = [
  slot("a", "10:00", "10:30"),
  slot("b", "10:30", "11:00"),
  slot("c", "11:00", "11:30"),
  slot("e", "12:00", "12:30"),
];

describe("start times for an N-slot service", () => {
  it("offers every free slot when N = 1", () =>
    expect([...startRuns(free, 1).keys()]).toEqual(["a", "b", "c", "e"]));
  it("only offers starts with N back-to-back free slots", () => {
    const runs = startRuns(free, 2);
    expect([...runs.keys()]).toEqual(["a", "b"]);
    expect(runs.get("a")!.map((s) => s.id)).toEqual(["a", "b"]);
  });
  it("does not bridge a gap left by a held slot", () =>
    expect([...startRuns(free, 3).keys()]).toEqual(["a"]));
  it("offers nothing when the service is longer than any free run", () =>
    expect(startRuns(free, 4).size).toBe(0));
});

describe("after login", () => {
  it("sends a customer back to the barber page they came from", () =>
    expect(afterLogin("customer", "/barbers/123")).toBe("/barbers/123"));
  it("ignores off-site next links", () =>
    expect(afterLogin("customer", "//evil.example")).toBe("/barbers"));
  it("always sends a shop to its setup", () =>
    expect(afterLogin("shop", "/barbers/123")).toBe("/shop"));
  it("sends the admin to payouts after login", () =>
    expect(afterLogin("admin", "/barbers/123")).toBe("/admin/payouts"));
});

describe("errMessage", () => {
  it("reads the message off a PostgrestError-shaped object", () =>
    expect(errMessage({ message: "those times were just taken", code: "P0001" })).toBe(
      "those times were just taken",
    ));
  it("falls back when there is no message", () => expect(errMessage(null, "x")).toBe("x"));
});

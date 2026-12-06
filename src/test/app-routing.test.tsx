import { matchRoutes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { routes } from "@/App";

// Match routes without rendering: the pages need Supabase, which the test run lacks.
describe("App routing", () => {
  it.each([
    "/",
    "/login",
    "/barbers",
    "/bookings",
    "/shop",
    "/shop/bookings",
    "/shop/earnings",
    "/admin/payouts",
  ])("matches a page for %s", (path) => {
    const matches = matchRoutes(routes, path);
    expect(matches?.at(-1)?.route.path).toBe(path);
  });

  it("sends unknown paths to the 404 page", () => {
    expect(matchRoutes(routes, "/app")?.at(-1)?.route.path).toBe("*");
    expect(matchRoutes(routes, "/dashboard")?.at(-1)?.route.path).toBe("*");
  });
});

describe("Barber detail route", () => {
  it("matches /barbers/:id", () =>
    expect(matchRoutes(routes, "/barbers/abc")?.at(-1)?.route.path).toBe("/barbers/:id"));
});

export type AccountKind = "customer" | "shop";
export type Role = AccountKind | "admin";

// Presentation only. Permissions are enforced by Supabase RLS, not by this helper.
export function accountPresentation(profile: { role?: string | null }) {
  const isBarber = profile.role === "shop";
  return {
    isBarber,
    tag: isBarber ? "shop" : null,
    title: isBarber ? "Your shop is open for setup." : "A good hair day is on its way.",
    message: isBarber
      ? "Add your barbers, services and opening hours so customers can find you."
      : "Find a barber you like and book a time that suits you.",
  };
}

/**
 * Where a signed-in account lands after login. Shops go to their setup, the admin to payouts,
 * customers browse barbers.
 */
export function homeForRole(role: string | null | undefined): string {
  if (role === "shop") return "/shop";
  if (role === "admin") return "/admin/payouts";
  return "/barbers";
}

/**
 * After login a customer goes back to the page that sent them (e.g. a barber's page they wanted
 * to book). Only same-site paths are accepted; shops and the admin always land on their own home.
 */
export function afterLogin(role: string | null | undefined, next: string | null): string {
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  return role !== "shop" && role !== "admin" && safe ? safe : homeForRole(role);
}

export function signUpOptions(role: AccountKind, origin: string) {
  // Confirmation links land on /login, which sends the user on by their profiles.role.
  return { data: { role }, emailRedirectTo: `${origin}/login` };
}

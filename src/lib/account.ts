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
      : "Barbers near you are coming soon. Own a shop? Open it on Barberly in a few minutes.",
  };
}

/** Where a signed-in account lands after login. M1.1 only routes shop and customer. */
export function homeForRole(role: string | null | undefined): string {
  return role === "shop" ? "/shop" : "/barbers";
}

export function signUpOptions(role: AccountKind, origin: string) {
  // Confirmation links land on /login, which sends the user on by their profiles.role.
  return { data: { role }, emailRedirectTo: `${origin}/login` };
}

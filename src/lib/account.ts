export type AccountKind = "customer" | "shop";

// This is presentation-only metadata, never a permission or authorization check.
export function accountPresentation(metadata: Record<string, unknown>) {
  const isBarber = metadata["role"] === "shop";
  return {
    isBarber,
    tag: isBarber ? "barber" : null,
    title: isBarber ? "Your next chapter starts here." : "A good hair day is on its way.",
    message: isBarber
      ? "Your barber dashboard is coming soon — profile, services & schedule arrive in the next milestone."
      : "Barbers near you are coming soon — browse & booking arrive in the next milestone.",
  };
}

export function signUpOptions(role: AccountKind, origin: string) {
  return { data: { role }, emailRedirectTo: origin };
}

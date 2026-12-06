/**
 * Supabase returns PostgrestError / AuthError as plain objects ({ message, details, hint, code }),
 * not Error instances, so `err instanceof Error` misses them. Read `.message` off any object.
 */
export function errMessage(
  err: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (err && typeof err === "object" && "message" in err) {
    const message = String((err as { message: unknown }).message ?? "").trim();
    if (message) return message;
  }
  if (typeof err === "string" && err.trim()) return err;
  return fallback;
}

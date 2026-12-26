export type AccountRole = "passenger" | "driver" | "admin";
export type AccountProfile = {
  id: string;
  display_name: string;
  role: AccountRole;
};
export type PublicConfig = { url: string; key: string };
export function parsePublicConfig(
  url?: string,
  key?: string,
): PublicConfig | null {
  if (!url?.trim() || !key?.trim()) return null;
  try {
    const parsed = new URL(url.trim());
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.pathname !== "/" ||
      parsed.search ||
      parsed.hash
    )
      return null;
    // Restrict public client to known safe key shapes: publishable or legacy anon JWT.
    const k = key.trim();
    if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(k))
      return { url: parsed.origin, key: k };
    const parts = k.split(".");
    if (parts.length !== 3) return null;
    const claims = JSON.parse(
      atob(parts[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    if (claims.role !== "anon") return null;
    return { url: parsed.origin, key: k };
  } catch {
    return null;
  }
}
/** Supabase re-emits SIGNED_IN for the same account whenever a browser tab
 * regains focus. Only a different account, or sign-out, invalidates a profile. */
export function keepsLoadedProfile(
  event: string,
  loadedOwner: string | undefined,
  nextOwner: string | undefined,
) {
  return (
    event !== "SIGNED_OUT" && !!nextOwner && loadedOwner === nextOwner
  );
}
export function parseProfile(
  data: unknown,
  expectedId: string,
): AccountProfile | null {
  if (!data || typeof data !== "object") return null;
  const row = data as Record<string, unknown>;
  if (
    row.id !== expectedId ||
    typeof row.display_name !== "string" ||
    typeof row.role !== "string" ||
    !["passenger", "driver", "admin"].includes(row.role)
  )
    return null;
  return {
    id: expectedId,
    display_name: row.display_name,
    role: row.role as AccountRole,
  };
}
export function canOperateDriver(profile: AccountProfile | null): boolean {
  return profile?.role === "driver";
}
export function canOperateAdmin(profile: AccountProfile | null): boolean {
  return profile?.role === "admin";
}
export const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
export function validateAccountForm(
  email: string,
  password: string,
  name?: string,
): string | null {
  if (!validEmail(email))
    return "Enter a valid email address.";
  if (password.length < 8) return "Use a password with at least 8 characters.";
  if (
    name !== undefined &&
    (name.trim().length < 1 || name.trim().length > 100)
  )
    return "Enter a display name between 1 and 100 characters.";
  return null;
}

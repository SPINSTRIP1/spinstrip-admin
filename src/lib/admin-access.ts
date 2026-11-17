/**
 * Who may use the admin dashboard: accounts whose login carries the ADMIN role. The role shows up
 * in three places depending on the endpoint — the JWT's `roles` claim, a profile with role ADMIN,
 * or `permissions.isAdmin` — so any one of them is enough.
 */
import type { UserData } from "@/store/slices/authSlice";

/** The `roles` claim from a JWT, without verifying it (the API does that on every request). */
export function rolesFromToken(token: string | null | undefined): string[] {
  if (!token) return [];
  try {
    const payload = token.split(".")[1];
    const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return Array.isArray(json.roles) ? json.roles.map((r: unknown) => String(r).toUpperCase()) : [];
  } catch {
    return [];
  }
}

/** When the JWT expires, in ms since epoch; null if it can't be read. */
export function tokenExpiry(token: string | null | undefined): number | null {
  if (!token) return null;
  try {
    const json = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof json.exp === "number" ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}

export function isAdminAccount(user: UserData | null | undefined, accessToken?: string | null): boolean {
  if (rolesFromToken(accessToken).includes("ADMIN")) return true;
  if (user?.capabilities?.isAdmin) return true;
  return !!user?.profiles?.some((p) => p.role?.toUpperCase() === "ADMIN");
}

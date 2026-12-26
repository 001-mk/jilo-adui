import type { UserRole } from "../types/auth";
import { navFor } from "./navigation";

export const ROLE_LABELS: Record<UserRole, string> = { superadmin: "Super Admin", admin: "Admin", staff: "Support", vendor: "Seller" };

/** Pages every signed-in panel user may open. */
const ALWAYS = ["/dashboard", "/settings"];
/** Pages reached from inside another page, with the permission they need. */
const EXTRA: { prefix: string; roles: UserRole[]; perm: string[] }[] = [
  { prefix: "/store/team", roles: ["vendor"], perm: ["store.team"] },
];

/**
 * Mirrors the API's permission checks so people only see what they can use. The API stays the real
 * boundary: hiding a page here is convenience, not security.
 */
export const canAccess = (role: UserRole, path: string, permissions: string[] = []) => {
  const match = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
  if (ALWAYS.some(match)) return true;
  if (EXTRA.some((e) => e.roles.includes(role) && e.perm.some((p) => permissions.includes(p)) && match(e.prefix))) return true;
  return navFor(role, permissions).some((s) => s.items.some((i) => match(i.path)));
};

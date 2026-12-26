import type { CSSProperties } from "react";
import type { UserRole } from "../types/auth";

export type PortalKey = "superadmin" | "admin" | "staff" | "vendor";

export interface Portal {
  key: PortalKey;
  role: UserRole;
  name: string;
  short: string;
  tagline: string;
  headline: string;
  perks: string[];
  /** Accent for the UI kit (--ui-accent) and portal CSS. */
  accent: string;
  accentLight: string;
  sidebar: string;
  showcase: string;
}

/**
 * One sign-in page and one look per role. Each portal only accepts accounts of its own role,
 * so a vendor can never land in the platform console by accident (and vice versa).
 */
export const PORTALS: Record<PortalKey, Portal> = {
  superadmin: {
    key: "superadmin", role: "superadmin", name: "Platform Control", short: "Super admin",
    tagline: "Owners & platform administrators",
    headline: "Govern the whole marketplace — people, money and security.",
    perks: ["Team & role management", "Audit trail of every sensitive action", "Platform configuration overview"],
    accent: "#d94f12", accentLight: "#ff9a5a", sidebar: "#1c120d",
    showcase: "radial-gradient(circle at 15% 10%,#743014 0,#2b180f 45%,#130c08 100%)",
  },
  admin: {
    key: "admin", role: "admin", name: "Admin Console", short: "Admin",
    tagline: "Marketplace operations",
    headline: "Run vendors, catalog, orders and payouts from one workspace.",
    perks: ["Approve vendors & products", "Orders, refunds & payouts", "Coupons, banners & content"],
    accent: "#f26522", accentLight: "#ffab73", sidebar: "#19120e",
    showcase: "radial-gradient(circle at 10% 10%,#6f3216 0,#2b1a11 42%,#120d09 100%)",
  },
  staff: {
    key: "staff", role: "staff", name: "Support Desk", short: "Support",
    tagline: "Customer support & moderation",
    headline: "Help customers fast and keep the marketplace clean.",
    perks: ["Order & customer lookup", "Review and comment moderation", "Customer enquiry inbox"],
    accent: "#e97716", accentLight: "#ffc078", sidebar: "#1c150e",
    showcase: "radial-gradient(circle at 12% 12%,#75400f 0,#2e1e0f 45%,#130e08 100%)",
  },
  vendor: {
    key: "vendor", role: "vendor", name: "Seller Hub", short: "Seller",
    tagline: "For marketplace sellers",
    headline: "Sell more with less effort — your store, orders and earnings in one place.",
    perks: ["List products & manage stock", "Ship orders & track deliveries", "Earnings, payouts & store coupons"],
    accent: "#ed7b18", accentLight: "#ffc46b", sidebar: "#1a150d",
    showcase: "radial-gradient(circle at 12% 12%,#70420f 0,#2a2010 45%,#120e08 100%)",
  },
};

export const portalForRole = (role?: UserRole | null): Portal => PORTALS[(role as PortalKey) ?? "admin"] ?? PORTALS.admin;
export const isPortalKey = (value?: string): value is PortalKey => Boolean(value && Object.prototype.hasOwnProperty.call(PORTALS, value));
export const loginPath = (role?: UserRole | null) => `/login/${portalForRole(role).key}`;

const LAST_PORTAL = "last_portal";
/** Remembers which sign-in page this browser used, so expired sessions return there. */
export const rememberPortal = (key: string) => { try { localStorage.setItem(LAST_PORTAL, key); } catch { /* storage may be blocked */ } };
export const lastPortal = () => { try { return localStorage.getItem(LAST_PORTAL); } catch { return null; } };

/** CSS variables a portal's colours are read from (see index.css). */
export const portalCssVars = (p: Portal) => ({ "--ui-accent": p.accent, "--p-accent": p.accent, "--p-accent-light": p.accentLight, "--p-sidebar": p.sidebar, "--p-showcase": p.showcase }) as CSSProperties;

import type { VendorOrderStatus } from "../../api/admin";

// Mirrors the API's order state machine (backend: orders/order-status.ts).
const NEXT: Record<VendorOrderStatus, VendorOrderStatus[]> = {
  awaiting_payment: [], pending: ["confirmed", "cancelled"], confirmed: ["processing", "cancelled"], processing: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "delivered", "returned"], out_for_delivery: ["delivered", "returned"], delivered: ["returned"], cancelled: [], returned: [],
};
/** Statuses an actor may move a seller's part of an order to. Sellers cannot mark returns. */
export const nextStatuses = (from: VendorOrderStatus, vendor: boolean) => NEXT[from].filter((to) => !vendor || to !== "returned");

/** The happy path, used for progress steps. */
export const FLOW: VendorOrderStatus[] = ["pending", "confirmed", "processing", "shipped", "out_for_delivery", "delivered"];

/** Waiting on the seller for more than 48 hours (same rule as the API's "stale" filter). */
export const isOverdue = (status: VendorOrderStatus, createdAt: string) => (status === "pending" || status === "confirmed") && Date.now() - new Date(createdAt).getTime() > 48 * 3600 * 1000;

export const ageLabel = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
};

/** The package has a made-to-order item (the buyer sent customization details). */
export const hasCustomization = (items?: { customization?: unknown }[]) => Boolean(items?.some((i) => i.customization));

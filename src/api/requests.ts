import { apiGet, apiPatch, apiPost } from "./auth";
import { documentUrl } from "./commerce";
import type { Page } from "./marketplace";

type Params = Record<string, unknown>;

// ---------- seller requests ----------
export type VendorRequestType =
  | "profile_change" | "tax_rate" | "attribute_value" | "unit" | "category_correction"
  | "commission_revision" | "early_payout" | "settlement_dispute" | "suspension_appeal" | "account_closure" | "other";
export type VendorRequestGroup = "account" | "catalog" | "finance" | "other";
export type VendorRequestStatus = "pending" | "under_review" | "needs_info" | "approved" | "rejected" | "cancelled";

export const VR_TYPES: Record<VendorRequestType, { label: string; group: VendorRequestGroup; hint: string }> = {
  profile_change: { label: "Business details change", group: "account", hint: "Legal / store name, pickup address, GSTIN or courier pickup location." },
  tax_rate: { label: "GST rate", group: "catalog", hint: "A GST rate that isn't in the list yet." },
  attribute_value: { label: "Attribute value", group: "catalog", hint: "A value missing from a dropdown (e.g. a new size or colour)." },
  unit: { label: "Unit of measure", group: "catalog", hint: "A unit you need (e.g. dozen, bundle, sq ft)." },
  category_correction: { label: "Move product to another category", group: "catalog", hint: "A live product is in the wrong category. Commission and price follow the new one." },
  commission_revision: { label: "Commission revision", group: "finance", hint: "Ask for a different commission rate (e.g. for volume)." },
  early_payout: { label: "Early payout", group: "finance", hint: "Ask to be paid before the normal settlement date." },
  settlement_dispute: { label: "Settlement dispute", group: "finance", hint: "An amount in a payout or on an order looks wrong." },
  suspension_appeal: { label: "Suspension appeal", group: "account", hint: "Your store is suspended and you want it reviewed." },
  account_closure: { label: "Close my store", group: "account", hint: "Stop selling permanently. Open orders, returns and balance must be settled first." },
  other: { label: "Something else", group: "other", hint: "Anything else for the marketplace team." },
};
export const VR_GROUP_LABELS: Record<VendorRequestGroup, string> = { account: "Account", catalog: "Catalog", finance: "Money", other: "Other" };
export const VR_STATUS: Record<VendorRequestStatus, { label: string; color: string }> = {
  pending: { label: "Pending", color: "orange" }, under_review: { label: "Under review", color: "blue" }, needs_info: { label: "Needs your reply", color: "gold" },
  approved: { label: "Approved", color: "green" }, rejected: { label: "Rejected", color: "red" }, cancelled: { label: "Cancelled", color: "default" },
};

export interface VendorRequestRow { id: string; number: string; type: VendorRequestType; group: VendorRequestGroup; status: VendorRequestStatus; subject: string; createdAt: string; updatedAt: string; reviewedAt: string | null; adminNote: string | null; vendorId: string; storeName: string; vendorStatus: string }
export interface VendorRequestDetail extends VendorRequestRow {
  details: string; payload: Record<string, unknown>; resolution: Record<string, unknown> | null; productId: string | null; productName: string | null; productCategory: string | null;
  vendorStatusReason: string | null; targetCategory?: string | null; current?: Record<string, unknown>; blockers?: string[];
  balance?: { available: number; onHold: number; total: number };
  history: { id: string; action: string; note: string | null; actorRole: "seller" | "staff" | "system"; actorEmail: string | null; createdAt: string }[];
  documents: { id: string; fileName: string; contentType: string; size: number; createdAt: string }[];
}
export interface VendorRequestInput { type: VendorRequestType; subject: string; details?: string; productId?: string; payload?: Record<string, unknown> }
export interface VendorRequestDecision { action: "review" | "needs_info" | "approve" | "reject"; note?: string; commissionRate?: number }
export interface StoreStatus { status: string; statusReason: string | null; storeName: string; openAppeal: string | null; isOwner: boolean }

export const vendorRequestsApi = {
  mine: (p: Params) => apiGet<Page<VendorRequestRow> & { counts?: { open: number; needsInfo: number; approved: number; rejected: number; all: number } }>("/vendor/requests", p),
  get: (id: string) => apiGet<VendorRequestDetail>(`/vendor/requests/${id}`),
  create: (d: VendorRequestInput) => apiPost<VendorRequestDetail>("/vendor/requests", d),
  reply: (id: string, note: string) => apiPost<VendorRequestDetail>(`/vendor/requests/${id}/reply`, { note }),
  cancel: (id: string) => apiPost<VendorRequestDetail>(`/vendor/requests/${id}/cancel`),
  upload: (id: string, file: File) => { const body = new FormData(); body.append("file", file); return apiPost<VendorRequestDetail>(`/vendor/requests/${id}/documents`, body); },
  documentUrl: (id: string, docId: string) => documentUrl(`/vendor/requests/${id}/documents/${docId}`),
  closureCheck: () => apiGet<{ blockers: string[] }>("/vendor/requests/closure-check"),
  storeStatus: () => apiGet<StoreStatus>("/vendor/requests/store-status"),
  taxRates: () => apiGet<{ rates: number[] }>("/vendor/tax-rates"),
  admin: {
    list: (p: Params) => apiGet<Page<VendorRequestRow>>("/admin/vendor-requests", p),
    get: (id: string) => apiGet<VendorRequestDetail>(`/admin/vendor-requests/${id}`),
    decide: (id: string, d: VendorRequestDecision) => apiPost<VendorRequestDetail>(`/admin/vendor-requests/${id}/decision`, d),
    documentUrl: (id: string, docId: string) => documentUrl(`/admin/vendor-requests/${id}/documents/${docId}`),
  },
};

// ---------- support tickets ----------
export type TicketCategory = "order" | "delivery" | "payment" | "refund" | "return" | "product" | "seller" | "account" | "payout" | "technical" | "complaint" | "other";
export type TicketStatus = "open" | "in_progress" | "waiting" | "resolved" | "closed";
export type TicketPriority = "low" | "normal" | "high" | "urgent";
export const TICKET_CATEGORY_LABELS: Record<TicketCategory, string> = {
  order: "Order", delivery: "Delivery", payment: "Payment", refund: "Refund", return: "Return", product: "Product", seller: "Seller",
  account: "Account", payout: "Payout", technical: "Technical problem", complaint: "Complaint", other: "Other",
};
export const TICKET_STATUS: Record<TicketStatus, { label: string; color: string }> = {
  open: { label: "Open", color: "orange" }, in_progress: { label: "In progress", color: "blue" }, waiting: { label: "Waiting for reply", color: "gold" },
  resolved: { label: "Resolved", color: "green" }, closed: { label: "Closed", color: "default" },
};
export const PRIORITY_COLORS: Record<TicketPriority, string> = { low: "default", normal: "blue", high: "orange", urgent: "red" };

export interface TicketRow { id: string; number: string; category: TicketCategory; subject: string; status: TicketStatus; priority: TicketPriority; requesterRole: "customer" | "vendor"; lastMessageAt: string; createdAt: string; locked: boolean; sellerCanReply: boolean; orderNumber: string | null; storeName: string | null; assignedTo?: string | null; assignedToId?: string | null; firstResponseAt?: string | null; lastAuthor: "customer" | "seller" | "staff" | null }
export interface TicketMessage { id: string; authorRole: "customer" | "seller" | "staff"; body: string; internal: boolean; createdAt: string; authorEmail?: string | null }
export interface TicketDetail extends TicketRow { vendorOrderNumber: string | null; customerEmail?: string; customerName?: string; resolvedAt: string | null; messages: TicketMessage[] }
export interface TicketUpdate { status?: TicketStatus; priority?: TicketPriority; assignedToId?: string | null; sellerCanReply?: boolean; locked?: boolean; note?: string }

const ticketApi = (base: string) => ({
  list: (p: Params) => apiGet<Page<TicketRow>>(base, p),
  get: (id: string) => apiGet<TicketDetail>(`${base}/${id}`),
  reply: (id: string, body: string, internal?: boolean) => apiPost<TicketDetail>(`${base}/${id}/reply`, { body, ...(internal ? { internal } : {}) }),
});
export const supportApi = {
  vendor: { ...ticketApi("/vendor/support"), create: (d: { category: TicketCategory; subject: string; message: string; vendorOrderId?: string }) => apiPost<TicketDetail>("/vendor/support", d), close: (id: string) => apiPost<TicketDetail>(`/vendor/support/${id}/close`) },
  admin: { ...ticketApi("/admin/support"), update: (id: string, d: TicketUpdate) => apiPatch<TicketDetail>(`/admin/support/${id}`, d) },
};

// ---------- request center ----------
export interface CenterItem { key: string; label: string; count: number; link: string; perm: string[]; tone: "info" | "warn" | "danger" }
export const requestCenterApi = { overview: () => apiGet<{ groups: { title: string; items: CenterItem[] }[] }>("/admin/request-center") };

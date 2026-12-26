import { API_BASE, apiDelete, apiGet, apiPatch, apiPost, apiPut, authClient } from "./auth";
import type { Page } from "./marketplace";

type Params = Record<string, unknown>;

/** Absolute API URL for documents opened in a new tab (invoices, credit notes). The session cookie goes along. */
export const documentUrl = (path: string) => `${API_BASE}${path}`;

// ---------- returns ----------
export type ReturnStatus = "requested" | "approved" | "rejected" | "received" | "cancelled";
export type RefundState = "none" | "pending" | "processed" | "failed";
export interface ReturnLine { orderItemId: string; productName: string; variantTitle: string; imageUrl: string | null; quantity: number; amount: number }
export interface ReturnRequest {
  id: string; returnNumber: string; vendorOrderId: string; orderId: string; vendorId: string; status: ReturnStatus; reason: string; reasonLabel: string;
  comment: string; images: string[]; items: ReturnLine[]; refundAmount: number; decisionNote: string | null; escalated: boolean; escalationNote: string | null;
  refundStatus: RefundState; refundReference: string | null; restocked: boolean; decidedAt: string | null; receivedAt: string | null; createdAt: string;
  vendorOrderNumber?: string; orderNumber?: string; paymentMethod?: "razorpay" | "cod"; customer?: { name: string; email: string }; vendor?: { id: string; storeName: string };
  resolution: Resolution; responsibility: Responsibility; grossAmount: number; customerDeduction: number; vendorPenalty: number;
  inspectionCondition: ItemCondition | null; inspectionNote: string | null; replacementVendorOrderId: string | null;
  pickupRequired: boolean; pickupStatus: PickupStatus; pickupCarrier: string | null; pickupAwb: string | null;
}
export type Resolution = "refund" | "replacement";
export type Responsibility = "pending" | "vendor" | "customer_policy" | "courier" | "company" | "customer";
export type ItemCondition = "good" | "damaged" | "expired" | "repairable" | "unsafe" | "missing";
export type PickupStatus = "pending" | "scheduled" | "picked_up" | "delivered" | "failed" | "not_required";
export const RESPONSIBILITY_LABELS: Record<Responsibility, string> = {
  pending: "Not decided yet", vendor: "Seller (defect, wrong or expired item)", customer_policy: "Customer's choice (policy return)",
  courier: "Courier (damaged or lost in transit)", company: "Marketplace (our mistake)", customer: "Customer (misuse — not returnable)",
};
export const CONDITION_LABELS: Record<ItemCondition, string> = {
  good: "Good — back on sale", damaged: "Damaged", expired: "Expired", repairable: "Repairable", unsafe: "Unsafe — dispose", missing: "Missing — not received",
};
export const PICKUP_LABELS: Record<PickupStatus, string> = {
  pending: "Pickup to schedule", scheduled: "Pickup scheduled", picked_up: "Picked up", delivered: "Back with the seller", failed: "Pickup failed", not_required: "No pickup needed",
};
export interface ReturnStats { /** Requests the seller doesn't answer are approved after this many hours. */ autoApproveHours?: number; requested: number; approved: number; escalated: number; refundDue: number; needsResponsibility: number; pickupPending: number; openClaims: number }
export type ReturnDecision = {
  action: "approve" | "reject" | "receive"; note?: string; restock?: boolean; condition?: ItemCondition; pickupRequired?: boolean;
  responsibility?: Responsibility; vendorPenalty?: number; customerDeduction?: number;
};
export type ClaimStatus = "open" | "submitted" | "approved" | "rejected" | "settled";
export interface CourierClaim {
  id: string; returnRequestId: string; returnNumber: string; storeName: string; vendorOrderId: string; carrier: string | null; awb: string | null;
  amountClaimed: number; amountRecovered: number; status: ClaimStatus; note: string | null; createdAt: string; updatedAt: string;
}
export interface InventoryAdjustment { id: string; quantity: number; condition: ItemCondition; note: string | null; createdAt: string; productName: string; variant: string; sku: string; returnNumber: string | null; storeName: string }
export interface ReturnReport {
  from: string; to: string; marketplaceCost: number;
  byParty: { responsibility: Responsibility; resolution: Resolution; returns: number; refunded: number; value: number; penalties: number; deductions: number }[];
  courier: { claimed: number; recovered: number; open: number }; stock: { restocked: number; notSellable: number };
}
export type PickupUpdate = { pickupStatus: PickupStatus; pickupCarrier?: string; pickupAwb?: string };

export const returnsApi = {
  admin: {
    list: (params: Params) => apiGet<Page<ReturnRequest>>("/admin/returns", params),
    stats: () => apiGet<ReturnStats>("/admin/returns/stats"),
    decide: (id: string, d: ReturnDecision) => apiPatch<ReturnRequest>(`/admin/returns/${id}`, d),
    markRefunded: (id: string, reference: string) => apiPost<ReturnRequest>(`/admin/returns/${id}/refunded`, { reference }),
    retryRefund: (id: string) => apiPost<ReturnRequest>(`/admin/returns/${id}/retry-refund`),
    creditNoteUrl: (id: string) => documentUrl(`/admin/returns/${id}/credit-note`),
    responsibility: (id: string, d: { responsibility: Responsibility; vendorPenalty?: number; customerDeduction?: number; note?: string }) => apiPatch<ReturnRequest>(`/admin/returns/${id}/responsibility`, d),
    pickup: (id: string, d: PickupUpdate) => apiPatch<ReturnRequest>(`/admin/returns/${id}/pickup`, d),
    claims: (status?: ClaimStatus) => apiGet<CourierClaim[]>("/admin/returns/claims", status ? { status } : {}),
    updateClaim: (id: string, d: { status: ClaimStatus; amountRecovered?: number; note?: string; carrier?: string; awb?: string }) => apiPatch<{ id: string }>(`/admin/returns/claims/${id}`, d),
    adjustments: (params: { condition?: ItemCondition; vendorId?: string } = {}) => apiGet<InventoryAdjustment[]>("/admin/returns/adjustments", params),
    report: (params: { from?: string; to?: string } = {}) => apiGet<ReturnReport>("/admin/returns/report", params),
  },
  vendor: {
    list: (params: Params) => apiGet<Page<ReturnRequest>>("/vendor/returns", params),
    stats: () => apiGet<ReturnStats>("/vendor/returns/stats"),
    decide: (id: string, d: ReturnDecision) => apiPatch<ReturnRequest>(`/vendor/returns/${id}`, d),
    creditNoteUrl: (id: string) => documentUrl(`/vendor/returns/${id}/credit-note`),
    pickup: (id: string, d: PickupUpdate) => apiPatch<ReturnRequest>(`/vendor/returns/${id}/pickup`, d),
    adjustments: (params: { condition?: ItemCondition } = {}) => apiGet<InventoryAdjustment[]>("/vendor/returns/adjustments/list", params),
  },
};

export const invoiceUrl = (vendorOrderId: string, as: "admin" | "vendor") =>
  documentUrl(as === "admin" ? `/admin/vendor-orders/${vendorOrderId}/invoice` : `/vendor/orders/${vendorOrderId}/invoice`);

// ---------- GST & withholding ----------
export interface GstRow { kind: "invoice" | "credit_note"; number: string; issuedAt: string; seller: string; sellerGstin: string | null; buyerState: string; interState: boolean; orderNumber: string; originalInvoiceNumber: string | null; taxable: number; cgst: number; sgst: number; igst: number; tax: number; shipping: number; total: number }
export interface Withholding { from: string; to: string; totals: { tcs: number; tds: number }; sellers: { vendorId: string; storeName: string; gstin: string | null; tcs: number; tds: number; orders: number }[] }
export const taxApi = {
  adminRegister: (from: string, to: string, vendorId?: string) => apiGet<GstRow[]>("/admin/gst/register", { from, to, vendorId }),
  vendorRegister: (from: string, to: string) => apiGet<GstRow[]>("/vendor/gst/register", { from, to }),
  adminWithholding: (from: string, to: string) => apiGet<Withholding>("/admin/finance/withholding", { from, to }),
  vendorWithholding: (from: string, to: string) => apiGet<Withholding>("/vendor/withholding", { from, to }),
  issueMissing: () => apiPost<{ issued: number }>("/admin/gst/issue-missing"),
};

// ---------- notifications ----------
export interface AppNotification { id: string; type: string; title: string; body: string; link: string | null; readAt: string | null; createdAt: string }
export const notificationsApi = {
  list: (params: Params = {}) => apiGet<Page<AppNotification>>("/notifications", { limit: 15, ...params }),
  unread: () => apiGet<{ count: number }>("/notifications/unread-count"),
  read: (id: string) => apiPost<void>(`/notifications/${id}/read`),
  readAll: () => apiPost<void>("/notifications/read-all"),
};

// ---------- product questions ----------
export interface ProductQuestion { id: string; productId: string; vendorId: string; userName: string; question: string; answer: string | null; answeredAt: string | null; status: "published" | "hidden"; createdAt: string; product?: { name: string; slug: string } }
export const questionsApi = {
  vendor: {
    list: (params: Params) => apiGet<Page<ProductQuestion>>("/vendor/questions", params),
    unanswered: () => apiGet<{ count: number }>("/vendor/questions/unanswered-count"),
    answer: (id: string, answer: string) => apiPatch<ProductQuestion>(`/vendor/questions/${id}/answer`, { answer }),
  },
  admin: {
    list: (params: Params) => apiGet<Page<ProductQuestion>>("/admin/questions", params),
    moderate: (id: string, status: "published" | "hidden") => apiPatch<ProductQuestion>(`/admin/questions/${id}`, { status }),
  },
};

// ---------- seller tools ----------
export interface ListingDraft { name: string; shortDescription: string; description: string; tags: string[]; suggestedHsnCode: string | null; missingInfo: string[] }
export const sellerToolsApi = {
  aiStatus: () => apiGet<{ enabled: boolean }>("/ai/status"),
  draftListing: (input: { notes: string; category?: string; brand?: string; currentName?: string }) => apiPost<ListingDraft>("/vendor/ai/listing", input),
  setHoliday: (until: string | null, message?: string) => apiPut<unknown>("/vendor/store/holiday", { until, message }),
  /** The commission/markup rule a product in this category would use. */
  commissionRule: (categoryId: string, productId?: string) => apiGet<CommissionRuleView>("/vendor/commission", { categoryId, productId }),
};

// ---------- analytics ----------
export interface PeriodStats { revenue: number; orders: number; units: number; averageOrder: number; cancelled: number; returnedUnits: number; deliveredUnits: number; returnRate: number; newReviews: number; averageRating: number | null }
export interface Analytics {
  days: number; current: PeriodStats; previous: PeriodStats; daily: { day: string; revenue: number; orders: number }[];
  topProducts: { productId: string; name: string; units: number; revenue: number }[]; topCategories: { categoryId: string; name: string; units: number; revenue: number }[];
  topVendors: { vendorId: string; storeName: string; revenue: number; orders: number }[]; returnReasons: { reason: string; count: number }[];
  lowStock: { productId: string; name: string; variant: string; sku: string; stock: number }[];
}
export const analyticsApi = {
  get: (scope: "admin" | "vendor", days: number, vendorId?: string) => apiGet<Analytics>(scope === "admin" ? "/admin/analytics" : "/vendor/analytics", { days, vendorId }),
  salesReport: (scope: "admin" | "vendor", from: string, to: string, vendorId?: string) => apiGet<Record<string, unknown>[]>(scope === "admin" ? "/admin/analytics/sales-report" : "/vendor/analytics/sales-report", { from, to, vendorId }),
};

// ---------- AI moderation & seller insights ----------
export interface ModerationFlag { id: string; entityType: "review" | "question" | "product"; entityId: string; verdict: "review" | "block"; categories: string[]; reason: string; createdAt: string; resolvedAt: string | null; resolution: string | null; productId: string | null; productName: string | null; productStatus: string | null; excerpt: string | null; contentStatus: string | null }
export interface SellerInsight { headline: string | null; highlights?: string[]; actions?: { title: string; detail: string }[]; createdAt?: string }
export const aiAdminApi = {
  flags: (params: Params) => apiGet<Page<ModerationFlag>>("/admin/moderation", params),
  flagCount: () => apiGet<{ count: number }>("/admin/moderation/count"),
  resolve: (id: string, action: "dismiss" | "hide") => apiPost<{ ok: true }>(`/admin/moderation/${id}/resolve`, { action }),
  insights: () => apiGet<SellerInsight>("/vendor/insights"),
  refreshInsights: () => apiPost<SellerInsight>("/vendor/insights/refresh"),
};

// ---------- bulk catalog tools ----------
export interface BulkPriceStockResult { updated: number; notFound: string[]; errors: { sku: string; error: string }[] }
export interface BulkCreateResult { created: number; failed: number; results: { index: number; id?: string; name: string; error?: string }[] }
export const bulkApi = {
  priceStock: (rows: { sku: string; price?: number; compareAtPrice?: number; stock?: number }[]) => apiPost<BulkPriceStockResult>("/vendor/products/bulk/price-stock", { rows }),
  create: (products: unknown[]) => apiPost<BulkCreateResult>("/vendor/products/bulk/create", { products }),
};

// ---------- access control ----------
export interface PermissionCatalog { platform: { key: string; label: string }[]; store: { key: string; label: string }[]; storeRoles: { key: string; label: string; permissions: string[] }[] }
export interface StaffRole { id: string; name: string; description: string; permissions: string[]; isSystem: boolean; members: number; createdAt: string }
export interface StaffMember { id: string; email: string; firstName: string; lastName: string | null; role: "super_admin" | "admin" | "support"; status: string; mfaEnabledAt: string | null; createdAt: string; staffRoleId: string | null }
export interface StoreMember { id: string; role: "manager" | "catalog" | "fulfilment"; createdAt: string; userId: string; email: string; firstName: string; lastName: string | null; lastLoginAt: string | null; joined: boolean; /** Latest invitation (password link) sent. */ invitedAt?: string | null; inviteExpiresAt?: string | null }
export interface StoreRoleInfo { key: StoreMember["role"]; label: string; permissions: { key: string; label: string }[] }
export const accessApi = {
  catalog: () => apiGet<PermissionCatalog>("/admin/access/permissions"),
  roles: () => apiGet<StaffRole[]>("/admin/access/roles"),
  createRole: (r: { name: string; description?: string; permissions: string[] }) => apiPost<{ id: string }>("/admin/access/roles", r),
  updateRole: (id: string, r: { name: string; description?: string; permissions: string[] }) => apiPatch<{ id: string }>(`/admin/access/roles/${id}`, r),
  deleteRole: (id: string) => apiDelete(`/admin/access/roles/${id}`),
  staff: () => apiGet<StaffMember[]>("/admin/access/staff"),
  createStaff: (s: { email: string; firstName: string; lastName?: string; password: string; staffRoleId: string }) => apiPost<{ id: string }>("/admin/access/staff", s),
  assign: (id: string, staffRoleId: string) => apiPatch<{ id: string }>(`/admin/access/staff/${id}`, { staffRoleId }),
};
export const storeTeamApi = {
  list: () => apiGet<StoreMember[]>("/vendor/team"),
  invite: (m: { email: string; firstName: string; role: StoreMember["role"] }) => apiPost<{ id: string }>("/vendor/team", m),
  setRole: (id: string, role: StoreMember["role"]) => apiPatch<{ id: string }>(`/vendor/team/${id}`, { role }),
  remove: (id: string) => apiDelete(`/vendor/team/${id}`),
  resend: (id: string) => apiPost<{ id: string }>(`/vendor/team/${id}/resend`),
  roles: () => apiGet<StoreRoleInfo[]>("/vendor/team/roles"),
};

// ---------- commission & markup ----------
export type CommissionMode = "commission" | "markup";
export type CommissionType = "percentage" | "fixed" | "hybrid";
export type CommissionScope = "global" | "category" | "vendor" | "product";
export interface CommissionRuleView { mode: CommissionMode; type: CommissionType; rate: number; fixedAmount: number; scope: CommissionScope | "none" }
export interface CommissionRule extends CommissionRuleView { id: string; scope: CommissionScope; scopeId: string | null; scopeName: string | null; isActive: boolean; note: string; updatedAt: string }
export type CommissionRuleInput = { id?: string; scope: CommissionScope; scopeId?: string | null; mode: CommissionMode; type: CommissionType; rate: number; fixedAmount: number; isActive: boolean; note?: string };
export interface RepricePreview { variants: number; products: number; cappedAtMrp: number; sample: { name: string; variant: string; from: number; to: number }[] }
export const commissionApi = {
  rules: () => apiGet<CommissionRule[]>("/admin/commission/rules"),
  preview: (r: CommissionRuleInput) => apiPost<RepricePreview>("/admin/commission/preview", r),
  save: (r: CommissionRuleInput) => apiPost<{ id: string; repriced: number }>("/admin/commission/rules", r),
  remove: (id: string) => apiDelete<{ repriced: number }>(`/admin/commission/rules/${id}`),
};

type RuleMath = Pick<CommissionRuleView, "mode" | "type" | "rate" | "fixedAmount">;
/** Same maths as the API (backend/src/common/commission.ts), for live previews only. */
export const commissionMath = {
  margin: (r: Pick<CommissionRuleView, "type" | "rate" | "fixedAmount">, base: number) => Math.max(0, (r.type === "fixed" ? 0 : Math.round((base * r.rate) / 100)) + (r.type === "percentage" ? 0 : r.fixedAmount)),
  customerPrice(r: RuleMath, vendorPrice: number, mrp?: number | null) {
    if (r.mode !== "markup") return vendorPrice;
    const p = vendorPrice + this.margin(r, vendorPrice);
    return mrp && mrp > 0 ? Math.max(vendorPrice, Math.min(p, mrp)) : p;
  },
  sellerReceives(r: RuleMath, vendorPrice: number) {
    if (r.mode === "markup") return vendorPrice;
    return Math.max(0, vendorPrice - this.margin(r, vendorPrice));
  },
  describe: (r: Pick<CommissionRuleView, "mode" | "type" | "rate" | "fixedAmount">) => {
    const parts = [r.type !== "fixed" ? `${r.rate}%` : "", r.type !== "percentage" ? `₹${(r.fixedAmount / 100).toLocaleString("en-IN")} per unit` : ""].filter(Boolean).join(" + ");
    return r.mode === "markup" ? `${parts} added on top` : `${parts} commission`;
  },
};

// ---------- Razorpay Route ----------
export interface RouteStatus { enabled: boolean; routeAccountId?: string | null; routeStatus?: string; routeStatusReason?: string | null; routeUpdatedAt?: string | null }
export interface RouteTransfer { id: string; providerTransferId: string; amount: number; amountReversed: number; recoveryDeducted: number; status: string; settlementStatus: string | null; onHoldUntil: string | null; error: string | null; createdAt: string; vendorOrderNumber: string; orderStatus: string; storeName: string; vendorId: string }
export interface RouteSummary extends RouteStatus { settled: number; pending: number; reversed: number; recovered: number }
export const routeApi = {
  status: (vendorId: string) => apiGet<RouteStatus>(`/admin/vendors/${vendorId}/route`),
  connect: (vendorId: string, body: { businessType: string; stakeholderName: string; subcategory: string }) => apiPost<RouteStatus>(`/admin/vendors/${vendorId}/route`, body),
  refresh: (vendorId: string) => apiPost<RouteStatus>(`/admin/vendors/${vendorId}/route/refresh`),
  transfers: (params: Params) => apiGet<Page<RouteTransfer>>("/admin/finance/route/transfers", params),
  sync: (id: string) => apiPost<{ status: string; settlementStatus: string | null }>(`/admin/finance/route/transfers/${id}/sync`),
  recoveries: () => apiGet<{ vendorId: string; storeName: string; owed: number }[]>("/admin/finance/route/recoveries"),
  vendorSummary: () => apiGet<RouteSummary>("/vendor/route"),
  vendorTransfers: (params: Params) => apiGet<Page<RouteTransfer>>("/vendor/route/transfers", params),
};

// ---------- buyer–seller chat ----------
export interface ChatFile { url: string; name: string; contentType: string }
export interface ChatProductCard { id: string; name: string; slug: string; imageUrl: string | null }
export interface ChatConversation {
  id: string; lastMessage: string; lastSender: "customer" | "vendor" | null; lastMessageAt: string; unread: number; createdAt: string;
  store: { id: string; storeName: string; slug: string; logoUrl: string | null }; customer: { name: string }; product: ChatProductCard | null;
}
export interface ChatMessage { id: string; senderRole: "customer" | "vendor"; body: string; attachments: ChatFile[]; createdAt: string; product: ChatProductCard | null }
export interface ChatThread {
  conversation: { id: string; store: ChatConversation["store"] & { city: string | null; onHoliday: boolean }; customer: { name: string }; product: ChatProductCard | null;
    orders?: { id: string; vendorOrderNumber: string; status: string; total: number; createdAt: string; customized: boolean }[] };
  items: ChatMessage[]; hasMore: boolean;
}
export const chatApi = {
  list: (params: Params) => apiGet<Page<ChatConversation>>("/vendor/chats", params),
  unread: () => apiGet<{ conversations: number; messages: number }>("/vendor/chats/unread-count"),
  messages: (id: string, before?: string) => apiGet<ChatThread>(`/vendor/chats/${id}/messages`, before ? { before } : undefined),
  send: (id: string, data: { body?: string; attachments?: ChatFile[] }) => apiPost<ChatMessage>(`/vendor/chats/${id}/messages`, data),
  /** Photo or PDF for a chat message (POST /uploads/files/custom). */
  upload: async (file: File): Promise<ChatFile> => {
    const body = new FormData(); body.append("file", file);
    const { data } = await authClient.post<{ url: string; contentType: string }>("/uploads/files/custom", body, { timeout: 60_000 });
    return { url: data.url, name: file.name.slice(0, 120) || "file", contentType: data.contentType };
  },
};

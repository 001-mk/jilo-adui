import { apiDelete, apiGet, apiPatch, apiPost, apiPut, authClient } from "./auth";
import { downloadText, safeCell } from "../helper/csv";
import type { Page } from "./marketplace";

type Params = Record<string, unknown>;
export type Moderation = "pending" | "published" | "hidden";
export type ProductStatus = "draft" | "pending_review" | "active" | "rejected" | "archived";
export type OrderStatus = "pending_payment" | "placed" | "in_progress" | "completed" | "cancelled";
export type PaymentStatus = "pending" | "paid" | "failed" | "refunded" | "partially_refunded";
export type VendorOrderStatus = "awaiting_payment" | "pending" | "confirmed" | "processing" | "shipped" | "out_for_delivery" | "delivered" | "cancelled" | "returned";
export type EnquiryStatus = "new" | "in_progress" | "closed";
export type UploadFolder = "products" | "categories" | "stores" | "avatars" | "blogs" | "banners" | "reviews" | "returns";

export interface Category { id: string; name: string; slug: string; parentId: string | null; imageUrl: string | null; position: number; isActive: boolean; returnWindowDays?: number | null; returnWindowHours?: number | null; returnReasons?: string[] | null; allowReplacement?: boolean | null; createdAt: string }
export interface Variant { id?: string; sku: string; title: string; attributes?: Record<string, string>; price: number; /** What the seller entered; `price` is what customers pay. */ vendorPrice?: number; compareAtPrice?: number | null; stock: number; isActive?: boolean; /** One of the product images, shown when this variant is picked. */ imageUrl?: string | null; batchNumber?: string | null; expiresOn?: string | null; /** EAN-8/UPC/EAN-13/GTIN-14 */ barcode?: string | null; weightGrams?: number | null; lengthCm?: number | null; breadthCm?: number | null; heightCm?: number | null }
export interface DuplicateMatch { id: string; name: string; slug: string; status: ProductStatus; storeName: string; sameSeller: boolean; reason: "same_barcode" | "same_seller_title" | "similar_title"; score: number }
export interface Product { id: string; vendorId: string; vendor?: { id: string; storeName: string; slug: string }; name: string; slug: string; description: string; shortDescription: string; categoryId: string; category?: { id: string; name: string }; tags: string[]; brand: string | null; images: { url: string; alt?: string }[]; taxRate: number; status: ProductStatus; rejectionReason: string | null; isFeatured: boolean; isNewArrival: boolean; isPopular: boolean; isBestDeal: boolean; linkedProductIds?: string[]; hsnCode?: string | null; deliveryType?: "standard" | "local"; isCustomizable?: boolean; customizationRequired?: boolean; customizationHint?: string | null; brandId?: string | null; specs?: Record<string, string>; catalogRequests?: { id: string; number: string; type: string; name: string; status: string; adminNote: string | null }[]; minPrice: number; ratingAvg: number; ratingCount: number; soldCount: number; variants: Variant[]; createdAt: string; updatedAt: string }
export interface ProductStats { byStatus: Record<"total" | ProductStatus, number>; oldestPendingAt: string | null; outOfStock: number; lowStock: number; lowStockThreshold: number; flags: { featured: number; newArrival: number; popular: number; bestDeal?: number }; neverSold: number; liveStores: number; unitsSold: number }
export type ProductSort = "updated" | "waiting" | "newest" | "name" | "price_asc" | "price_desc" | "best_selling" | "rating";
export type ProductInput = { name: string; description: string; shortDescription?: string; categoryId?: string; brandId?: string; brandMode?: "own" | "generic"; catalogRequestIds?: string[]; specs?: Record<string, string>; tags?: string[]; brand?: string; hsnCode?: string; deliveryType?: "standard" | "local"; isCustomizable?: boolean; customizationRequired?: boolean; customizationHint?: string; linkedProductIds?: string[]; images?: { url: string; alt?: string }[]; variants: Variant[]; taxRate?: number; submit?: boolean };

export interface Address { fullName?: string; phone?: string; alternatePhone?: string | null; line1?: string; line2?: string | null; landmark?: string | null; city?: string; state?: string; postalCode?: string; country?: string }
export interface CustomizationFile { url: string; name: string; contentType: string }
/** What the buyer asked to be made, snapshotted on the order item. */
export interface Customization { details: string; files: CustomizationFile[] }
export interface OrderItem { id: string; productId: string; productName: string; variantTitle: string; variantSku: string; imageUrl: string | null; unitPrice: number; quantity: number; taxAmount: number; discountAmount: number; lineTotal: number; customization?: Customization | null }
export interface VendorOrder { id: string; vendorOrderNumber: string; orderId: string; vendorId: string; vendor?: { id: string; storeName: string }; status: VendorOrderStatus; subtotal: number; platformDiscount: number; vendorDiscount: number; taxTotal: number; shippingTotal: number; total: number; commissionRate: number; commissionAmount: number; vendorEarning: number; refundStatus: "none" | "pending" | "processed" | "failed"; refundAmount: number; carrier: string | null; trackingNumber: string | null; deliveredAt: string | null; cancelledAt: string | null; cancelReason: string | null; deliveryMode?: "courier" | "local"; deliveryPartnerId?: string | null; items?: OrderItem[]; createdAt: string }
export interface StatusEvent { id: string; vendorOrderId: string; fromStatus: string | null; toStatus: string; note: string | null; changedByRole: string; createdAt: string }
export interface PaymentRecord { id: string; provider: string; providerOrderId: string; providerPaymentId: string | null; amount: number; currency: string; status: "created" | "captured" | "failed"; failureReason: string | null; capturedAt: string | null; createdAt: string }
export interface OrderStats { byStatus: Record<"total" | OrderStatus, number>; today: { count: number; gmv: number }; last7Days: { count: number; gmv: number }; paymentMix30Days: Partial<Record<"cod" | "razorpay", number>>; attention: { stale: number; refundFailed: number } }
export interface VendorOrderStats { byStatus: Partial<Record<VendorOrderStatus, number>>; total: number; toShip: number }
export interface Order { payments?: PaymentRecord[]; customerOrders?: number; id: string; orderNumber: string; userId: string; user?: { id: string; email: string; firstName: string; lastName: string | null; phone: string | null }; status: OrderStatus; paymentMethod: "razorpay" | "cod"; paymentStatus: PaymentStatus; subtotal: number; discountTotal: number; taxTotal: number; shippingTotal: number; grandTotal: number; couponCode: string | null; shippingAddress: Address; contactEmail: string; notes: string | null; placedAt: string | null; cancelledAt: string | null; paymentDueAt?: string | null; riskScore?: number; riskReasons?: string[]; riskReviewedAt?: string | null; vendorOrders: VendorOrder[]; history?: StatusEvent[]; createdAt: string }
/** A vendor's share of an order, as the vendor endpoints return it. */
export type VendorOrderView = VendorOrder & { orderNumber: string; paymentMethod: Order["paymentMethod"]; paymentStatus: PaymentStatus; shippingAddress: Address; notes: string | null; placedAt: string | null; history?: StatusEvent[] };
export type StatusUpdate = { status: VendorOrderStatus; note?: string; carrier?: string; trackingNumber?: string; deliveryOtp?: string };

export interface CustomerStats { total: number; active: number; suspended: number; deleted: number; unverified: number; new7Days: number; new30Days: number; buyers: number; repeatBuyers: number; averageLifetimeSpend: number }
export interface CustomerSummary {
  orders: { placed: number; completed: number; cancelled: number; cod: number; spent: number; saved: number; averageOrder: number; firstOrderAt: string | null; lastOrderAt: string | null };
  engagement: Partial<Record<"reviews" | "comments" | "wishlist" | "cart" | "coupons" | "sessions", number>>;
  favouriteStores: { id: string; storeName: string; orders: number; spent: number }[];
  addresses: (Address & { id: string; label: string; isDefault: boolean })[];
}
export interface Customer { orders?: number; spent?: number; lastOrderAt?: string | null; id: string; email: string; firstName: string; lastName: string | null; phone: string | null; avatarUrl: string | null; role: string; status: "active" | "suspended" | "deleted"; emailVerifiedAt: string | null; lastLoginAt: string | null; createdAt: string }
export interface Coupon { id: string; code: string; description: string | null; type: "percentage" | "fixed"; value: number; minOrderAmount: number; maxDiscountAmount: number | null; startsAt: string | null; endsAt: string | null; usageLimit: number | null; perUserLimit: number | null; usedCount: number; isActive: boolean; isPublic?: boolean; createdAt: string }
export interface Banner { id: string; title: string; imageUrl: string; subtitle?: string | null; ctaLabel?: string | null; linkUrl: string | null; placement: string; position: number; isActive: boolean; startsAt: string | null; endsAt: string | null; createdAt: string }
export interface Blog { id: string; title: string; slug: string; coverImageUrl: string | null; excerpt: string; content?: string; tags: string[]; isPublished: boolean; publishedAt: string | null; createdAt: string }
export interface BlogComment { id: string; blogId: string; blog?: { id: string; title: string; slug: string }; userName: string; comment: string; status: Moderation; createdAt: string }
export interface Review { id: string; productId: string; product?: { id: string; name: string; slug: string }; userName: string; rating: number; title: string; comment: string; images: string[]; isVerifiedPurchase: boolean; status: Moderation; vendorReply: string | null; createdAt: string }
export interface Enquiry { id: string; name: string; email: string; phone: string | null; subject: string; message: string; status: EnquiryStatus; createdAt: string }
export interface Session { id: string; ip: string | null; userAgent: string | null; createdAt: string; lastUsedAt: string; expiresAt: string; /** The session making this request. */ current?: boolean }
/** Your own account, as GET /users/me returns it. */
export interface Profile { id: string; email: string; firstName: string; lastName: string | null; phone: string | null; avatarUrl: string | null; emailVerifiedAt: string | null; lastLoginAt: string | null; passwordChangedAt: string | null; mfaEnabledAt: string | null; createdAt: string }

const crud = <T, I = Partial<T>>(base: string) => ({
  create: (data: I) => apiPost<T>(base, data),
  update: (id: string, data: Partial<I>) => apiPatch<T>(`${base}/${id}`, data),
  remove: (id: string) => apiDelete(`${base}/${id}`),
});

export const adminApi = {
  categories: { list: () => apiGet<Category[]>("/admin/categories"), ...crud<Category, Partial<Pick<Category, "name" | "parentId" | "imageUrl" | "position" | "isActive" | "returnWindowDays" | "returnWindowHours" | "returnReasons" | "allowReplacement">>>("/admin/categories") },
  products: {
    list: (params: Params) => apiGet<Page<Product>>("/admin/products", params),
    stats: () => apiGet<ProductStats>("/admin/products/stats"),
    get: (id: string) => apiGet<Product>(`/admin/products/${id}`),
    approve: (id: string) => apiPatch<Product>(`/admin/products/${id}/approve`),
    reject: (id: string, reason: string) => apiPatch<Product>(`/admin/products/${id}/reject`, { reason }),
    flags: (id: string, flags: Partial<Pick<Product, "isFeatured" | "isNewArrival" | "isPopular" | "isBestDeal">>) => apiPatch<Product>(`/admin/products/${id}/flags`, flags),
    duplicates: (id: string) => apiGet<{ matches: DuplicateMatch[] }>(`/admin/products/${id}/duplicates`),
  },
  orders: {
    list: (params: Params) => apiGet<Page<Order>>("/admin/orders", params),
    stats: () => apiGet<OrderStats>("/admin/orders/stats"),
    get: (id: string) => apiGet<Order>(`/admin/orders/${id}`),
    setStatus: (vendorOrderId: string, data: StatusUpdate) => apiPatch<VendorOrder>(`/admin/vendor-orders/${vendorOrderId}/status`, data),
    retryRefund: (vendorOrderId: string) => apiPost<VendorOrder>(`/admin/vendor-orders/${vendorOrderId}/refund`),
  },
  customers: {
    list: (params: Params) => apiGet<Page<Customer>>("/admin/users", { role: "customer", ...params }),
    get: (id: string) => apiGet<Customer>(`/admin/users/${id}`),
    stats: () => apiGet<CustomerStats>("/admin/users/stats"),
    summary: (id: string) => apiGet<CustomerSummary>(`/admin/users/${id}/summary`),
    setStatus: (id: string, status: "active" | "suspended") => apiPatch<Customer>(`/admin/users/${id}/status`, { status }),
  },
  coupons: { list: () => apiGet<Coupon[]>("/admin/coupons"), ...crud<Coupon>("/admin/coupons") },
  banners: { list: () => apiGet<Banner[]>("/admin/banners"), ...crud<Banner>("/admin/banners") },
  blogs: { list: (params: Params) => apiGet<Page<Blog>>("/admin/blogs", params), get: (id: string) => apiGet<Blog>(`/admin/blogs/${id}`), ...crud<Blog>("/admin/blogs") },
  comments: { list: (params: Params) => apiGet<Page<BlogComment>>("/admin/blog-comments", params), moderate: (id: string, status: Moderation) => apiPatch<BlogComment>(`/admin/blog-comments/${id}`, { status }) },
  reviews: { list: (params: Params) => apiGet<Page<Review>>("/admin/reviews", params), moderate: (id: string, status: Moderation) => apiPatch<Review>(`/admin/reviews/${id}`, { status }) },
  enquiries: { list: (params: Params) => apiGet<Page<Enquiry>>("/admin/enquiries", params), setStatus: (id: string, status: EnquiryStatus) => apiPatch<Enquiry>(`/admin/enquiries/${id}`, { status }) },
};

export const vendorApi = {
  products: {
    list: (params: Params) => apiGet<Page<Product>>("/vendor/products", params),
    stats: () => apiGet<ProductStats>("/vendor/products/stats"),
    get: (id: string) => apiGet<Product>(`/vendor/products/${id}`),
    create: (data: ProductInput) => apiPost<Product>("/vendor/products", data),
    update: (id: string, data: Partial<ProductInput>) => apiPatch<Product>(`/vendor/products/${id}`, data),
    archive: (id: string) => apiDelete(`/vendor/products/${id}`),
  },
  categories: () => apiGet<(Category & { children?: Category[] })[]>("/categories"),
  /** Every brand with live products on the marketplace, so sellers reuse one spelling. */
  brands: () => apiGet<{ name: string; productCount: number }[]>("/products/brands"),
  orders: {
    list: (params: Params) => apiGet<Page<VendorOrderView>>("/vendor/orders", params),
    stats: () => apiGet<VendorOrderStats>("/vendor/orders/stats"),
    get: (id: string) => apiGet<VendorOrderView>(`/vendor/orders/${id}`),
    setStatus: (id: string, data: StatusUpdate) => apiPatch<VendorOrderView>(`/vendor/orders/${id}/status`, data),
  },
};

export const accountApi = {
  changePassword: (currentPassword: string, newPassword: string) => apiPost<void>("/auth/change-password", { currentPassword, newPassword }),
  sessions: () => apiGet<Session[]>("/auth/sessions"),
  logoutAll: () => apiPost<void>("/auth/logout-all"),
  logoutOthers: () => apiPost<void>("/auth/logout-others"),
  revokeSession: (id: string) => apiDelete(`/auth/sessions/${id}`),
  profile: () => apiGet<Profile>("/users/me"),
  updateProfile: (d: { firstName?: string; lastName?: string; phone?: string; avatarUrl?: string }) => apiPatch<Profile>("/users/me", d),
  mfaSetup: () => apiPost<{ secret: string; otpauthUrl: string }>("/auth/mfa/setup"),
  mfaEnable: (code: string) => apiPost<{ enabled: true; recoveryCodes: string[] }>("/auth/mfa/enable", { code }),
  mfaDisable: (password: string, code: string) => apiPost<{ enabled: false }>("/auth/mfa/disable", { password, code }),
};

export type LedgerType = "sale" | "return" | "payout" | "payout_reversal" | "adjustment" | "tcs" | "tcs_reversal" | "tds" | "tds_reversal" | "route_transfer" | "route_reversal" | "route_recovery" | "compensation" | "penalty" | "chargeback" | "advertising";
/** Every ledger entry type, in the order filters list them (matches the API enum). */
export const LEDGER_TYPES: LedgerType[] = ["sale", "return", "payout", "payout_reversal", "adjustment", "tcs", "tcs_reversal", "tds", "tds_reversal", "route_transfer", "route_reversal", "route_recovery", "compensation", "penalty", "chargeback", "advertising"];
export type PayoutStatus = "pending" | "processing" | "paid" | "failed" | "cancelled";
export interface VendorAddress { line1: string; line2?: string | null; city: string; state: string; postalCode: string; country: string }
export interface VendorDetail { id: string; ownerId: string; storeName: string; slug: string; description: string | null; logoUrl: string | null; bannerUrl: string | null; contactEmail: string; contactPhone: string; address: VendorAddress; gstin: string | null; bankAccountLast4: string | null; bankAccountUpdatedAt: string | null; courierPickupLocation: string | null; status: "pending" | "approved" | "rejected" | "suspended"; statusReason: string | null; commissionRate: number; approvedAt: string | null; createdAt: string; updatedAt: string; holidayUntil?: string | null; holidayMessage?: string | null; kycStatus?: "not_submitted" | "pending" | "verified" | "rejected"; isFeatured?: boolean; localDeliveryEnabled?: boolean; localPincodes?: string[] }
export interface Balance { currency: string; available: number; onHold: number; total: number; holdDays: number; /** Vendor endpoint only. */ payoutMinAmount?: number; openPayout?: boolean }
export interface ReviewSummary { total: number; average: number; unreplied: number; unrepliedLow: number; stars: Record<"1" | "2" | "3" | "4" | "5", number> }
export interface LedgerEntry { id: string; vendorId: string; vendor?: { id: string; storeName: string }; type: LedgerType; amount: number; currency: string; availableAt: string; vendorOrderId: string | null; payoutId: string | null; note: string | null; createdAt: string }
export interface Payout { id: string; vendorId: string; vendor?: { id: string; storeName: string }; amount: number; currency: string; status: PayoutStatus; mode: "manual" | "razorpayx"; reference: string | null; failureReason: string | null; note: string | null; paidAt: string | null; createdAt: string; approvalStatus?: "not_required" | "pending" | "approved"; requestedById?: string }
export interface PayoutDetails { id: string; storeName: string; gstin: string | null; pan: string | null; bankAccount: { accountHolderName: string; accountNumber: string; ifsc: string; bankName: string } | null }
export interface AuditLog { id: string; actorId: string | null; actorEmail: string | null; actorRole: string | null; action: string; entityType: string | null; entityId: string | null; metadata: Record<string, unknown>; ip: string | null; requestId: string | null; createdAt: string }
export interface Suppression { id: string; email: string; reason: string; detail: string | null; createdAt: string }
export interface PlatformConfig {
  appName: string; environment: string; webAppUrl: string; corsOrigins: string[];
  commerce: { currency: string; pricesIncludeTax: boolean; shippingFlatFee: number; freeShippingThreshold: number; defaultCommissionRate: number; productRequiresApproval: boolean; paymentTimeoutMinutes: number; payoutHoldDays: number; payoutMinAmount: number };
  security: { accessTokenMinutes: number; refreshTokenDays: number; loginMaxAttempts: number; loginLockMinutes: number; mfaRequiredForMoney: boolean; turnstileEnabled: boolean; cloudflareOnly: boolean };
  integrations: { email: boolean; emailFrom: string; adminAlertEmails: string[]; razorpay: boolean; razorpayWebhook: boolean; razorpayX: boolean; courier: string; storage: boolean };
  uploadMaxBytes: number;
}
export type StoreInput = { storeName?: string; description?: string | null; contactEmail: string; contactPhone: string; address?: VendorAddress; logoUrl?: string | null; bannerUrl?: string | null; gstin?: string; pan?: string };
export type BankAccountInput = { accountHolderName: string; accountNumber: string; ifsc: string; bankName: string };
export interface Shipment { id: string; status: string; error?: string | null; courierName: string | null; awb: string | null; labelUrl?: string | null; trackingUrl: string | null; expectedDeliveryAt: string | null; events?: { id: string; rawStatus: string; description: string | null; location: string | null; occurredAt: string }[] }

export type VendorStatusCounts = Record<"total" | VendorDetail["status"], number>;
export interface VendorSummary {
  owner: { id: string; email: string; name: string; phone: string | null; status: string; emailVerified: boolean; mfaEnabled: boolean; lastLoginAt: string | null; createdAt: string } | null;
  products: { byStatus: Record<string, number>; lowStock: number };
  orders: { byStatus: Record<string, number>; total: number; lastOrderAt: string | null; cancellationRate: number; returnRate: number; lateDispatches90d?: number; lateDispatchRate?: number };
  sales: { delivered: number; commission: number; earnings: number; last30Days: number; last30DaysOrders: number };
  rating: { average: number | null; reviews: number };
}
export type VendorSort = "newest" | "oldest" | "name" | "commission";

export interface TrendPoint { day: string; gmv: number; orders: number; netRevenue: number; refunds: number }
export interface VendorBalanceRow { vendorId: string; storeName: string; status: string; bankAccountLast4: string | null; bankAccountUpdatedAt: string | null; available: number; onHold: number; lastPaidAt: string | null; payoutInProgress: boolean }

export const opsApi = {
  financeTrend: (days: number) => apiGet<TrendPoint[]>("/admin/finance/trend", { days }),
  balances: (params: Params) => apiGet<Page<VendorBalanceRow>>("/admin/finance/balances", params),
  vendors: (params: Params) => apiGet<Page<VendorDetail>>("/admin/vendors", params),
  vendorStats: () => apiGet<VendorStatusCounts>("/admin/vendors/stats"),
  vendorSummary: (id: string) => apiGet<VendorSummary>(`/admin/vendors/${id}/summary`),
  vendor: (id: string) => apiGet<VendorDetail>(`/admin/vendors/${id}`),
  payoutDetails: (id: string) => apiGet<PayoutDetails>(`/admin/vendors/${id}/payout-details`),
  vendorBalance: (vendorId: string) => apiGet<Balance>(`/admin/finance/vendors/${vendorId}/balance`),
  ledger: (params: Params) => apiGet<Page<LedgerEntry>>("/admin/finance/ledger", params),
  adjust: (data: { vendorId: string; amount: number; note: string }) => apiPost<LedgerEntry>("/admin/finance/adjustments", data),
  payouts: (params: Params) => apiGet<Page<Payout>>("/admin/finance/payouts", params),
  createPayout: (data: { vendorId: string; amount?: number; note?: string }) => apiPost<Payout>("/admin/finance/payouts", data),
  markPaid: (id: string, reference: string) => apiPatch<Payout>(`/admin/finance/payouts/${id}/paid`, { reference }),
  cancelPayout: (id: string) => apiPost<Payout>(`/admin/finance/payouts/${id}/cancel`),
  setRole: (id: string, role: "customer" | "support" | "admin" | "super_admin") => apiPatch(`/admin/users/${id}/role`, { role }),
  suppressions: (params: Params) => apiGet<Page<Suppression>>("/admin/email-suppressions", params),
  suppress: (email: string, detail?: string) => apiPost("/admin/email-suppressions", { email, ...(detail ? { detail } : {}) }),
  unsuppress: (email: string) => apiDelete(`/admin/email-suppressions/${encodeURIComponent(email)}`),
  audit: (params: Params) => apiGet<Page<AuditLog>>("/admin/audit-logs", params),
  platform: () => apiGet<PlatformConfig>("/admin/platform"),
};

/** Seller-side endpoints (vendor role, or a customer applying to sell). */
export const vendorPortalApi = {
  myApplication: () => apiGet<VendorDetail>("/vendors/me"),
  apply: (data: StoreInput) => apiPost<VendorDetail>("/vendors/apply", data),
  updateStore: (data: Partial<Omit<StoreInput, "gstin" | "pan">>) => apiPatch<VendorDetail>("/vendor/store", data),
  setBankAccount: (data: BankAccountInput) => apiPut<VendorDetail>("/vendor/store/bank-account", data),
  coupons: { list: () => apiGet<Coupon[]>("/vendor/coupons"), ...crud<Coupon>("/vendor/coupons") },
  reviews: (params: Params) => apiGet<Page<Review> & { summary?: ReviewSummary }>("/vendor/reviews", params),
  reply: (id: string, comment: string) => apiPost<Review>(`/vendor/reviews/${id}/reply`, { comment }),
  balance: () => apiGet<Balance>("/vendor/balance"),
  ledger: (params: Params) => apiGet<Page<LedgerEntry>>("/vendor/ledger", params),
  payouts: (params: Params) => apiGet<Page<Payout>>("/vendor/payouts", params),
  requestPayout: (data: { amount?: number; note?: string }) => apiPost<Payout>("/vendor/payouts", data),
  shipment: (vendorOrderId: string) => apiGet<Shipment | null>(`/vendor/orders/${vendorOrderId}/shipment`),
  bookShipment: (vendorOrderId: string, data: { weightGrams?: number; lengthCm?: number; breadthCm?: number; heightCm?: number }) => apiPost<Shipment>(`/vendor/orders/${vendorOrderId}/shipment`, data),
  setStock: (productId: string, items: { sku: string; stock: number }[]) => apiPatch(`/vendor/products/${productId}/stock`, { items }),
};

/** Downloads rows as a CSV file (opens in Excel / Sheets). */
export const exportCsv = (filename: string, rows: Record<string, unknown>[]) => {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const cell = (v: unknown) => { const text = safeCell(v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v)); return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
  downloadText(filename, [headers.join(","), ...rows.map((r) => headers.map((h) => cell(r[h])).join(","))].join("\n"));
};

export const health = () => authClient.get("/health/ready", { timeout: 5_000 }).then(() => true, () => false);

/** Multipart upload through the API; returns the public CDN URL to save on the record. */
export const uploadImage = async (folder: UploadFolder, file: File) => {
  const body = new FormData();
  body.append("image", file);
  const { data } = await authClient.post<{ url: string }>(`/uploads/images/${folder}`, body, { timeout: 60_000 });
  return data.url;
};

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
/** Amounts are stored in paise. */
export const money = (paise: number | null | undefined) => inr.format((paise || 0) / 100);
export const dateLabel = (value?: string | null, withTime = false) => (value ? new Intl.DateTimeFormat("en-IN", withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(new Date(value)) : "—");
export const titleCase = (value: string) => value.replace(/_/g, " ").replace(/\b\w/g, (x) => x.toUpperCase()).replace(/\b(Tcs|Tds|Gst|Cod|Upi)\b/g, (x) => x.toUpperCase());

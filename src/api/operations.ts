import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "./auth";
import { documentUrl } from "./commerce";
import type { Page } from "./marketplace";

type Params = Record<string, unknown>;

// ---------- KYC ----------
export type KycStatus = "not_submitted" | "pending" | "verified" | "rejected";
export type DocStatus = "pending" | "verified" | "rejected";
export interface KycDocument { id: string; type: string; label: string; fileName: string; contentType: string; size: number; status: DocStatus; note: string | null; reviewedAt: string | null; createdAt: string }
export interface KycOverview {
  kycStatus: KycStatus; kycNote: string | null; kycReviewedAt: string | null; gstin: string | null; hasPan: boolean; hasBank: boolean;
  documents: KycDocument[];
  required: { type: string; label: string; verified: boolean; uploaded: boolean }[];
  types: { type: string; label: string; required: boolean }[];
}
export const kycApi = {
  mine: () => apiGet<KycOverview>("/vendor/kyc"),
  upload: (type: string, file: File) => { const body = new FormData(); body.append("type", type); body.append("file", file); return apiPost<{ id: string }>("/vendor/kyc/documents", body); },
  remove: (id: string) => apiDelete(`/vendor/kyc/documents/${id}`),
  myFileUrl: (id: string) => documentUrl(`/vendor/kyc/documents/${id}/file`),
  queue: () => apiGet<{ id: string; storeName: string; kycStatus: KycStatus; status: string; lastUpload: string; pendingDocuments: number }[]>("/admin/kyc/queue"),
  get: (vendorId: string) => apiGet<KycOverview>(`/admin/vendors/${vendorId}/kyc`),
  fileUrl: (vendorId: string, docId: string) => documentUrl(`/admin/vendors/${vendorId}/kyc/documents/${docId}/file`),
  decideDocument: (vendorId: string, docId: string, d: { status: "verified" | "rejected"; note?: string }) => apiPatch<KycOverview>(`/admin/vendors/${vendorId}/kyc/documents/${docId}`, d),
  decide: (vendorId: string, d: { status: "verified" | "rejected" | "pending"; note?: string }) => apiPatch<KycOverview>(`/admin/vendors/${vendorId}/kyc`, d),
};

// ---------- inventory ----------
export interface InventoryRow {
  variantId: string; sku: string; variant: string; stock: number; isActive: boolean; price: number; vendorPrice: number; stockValue: number;
  productId: string; productName: string; status: string; imageUrl: string | null; deliveryType: "standard" | "local"; vendorId: string; storeName: string; sold30d: number; lastMovement: string | null;
}
export interface InventorySummary { variants: number; outOfStock: number; lowStock: number; units: number; stockValue: number; lowStockAt: number }
export interface StockMovement { id: string; change: number; balance: number; reason: string; ref: string | null; createdAt: string; sku: string; variant: string; productName: string; storeName: string; actor: string | null }
export type AdjustReason = "received" | "damaged" | "expired" | "lost" | "count" | "other";
export const inventoryApi = (vendor: boolean) => {
  const base = vendor ? "/vendor/inventory" : "/admin/inventory";
  return {
    list: (p: Params) => apiGet<Page<InventoryRow>>(base, p),
    summary: () => apiGet<InventorySummary>(`${base}/summary`),
    movements: (p: Params) => apiGet<Page<StockMovement>>(`${base}/movements`, p),
    adjust: (variantId: string, d: { change: number; reason: AdjustReason; note?: string }) => apiPost<{ stock: number }>(`${base}/${variantId}/adjust`, d),
  };
};
export const MOVEMENT_LABELS: Record<string, string> = {
  opening: "Opening balance", created: "New variant", sale: "Sold", cancelled: "Order cancelled", unpaid: "Payment not completed", return: "Return restocked",
  replacement: "Replacement sent", bulk: "Spreadsheet update", edit: "Listing edited", adjust: "Stock update", restock: "Restocked",
  adjust_received: "Goods received", adjust_damaged: "Damaged", adjust_expired: "Expired", adjust_lost: "Lost", adjust_count: "Stock count", adjust_other: "Adjustment",
};

// ---------- payments ----------
export interface PaymentRow { id: string; provider: string; providerOrderId: string; providerPaymentId: string | null; amount: number; status: "created" | "captured" | "failed"; failureReason: string | null; capturedAt: string | null; createdAt: string; orderId: string; orderNumber: string; contactEmail: string; orderStatus: string; refunded: number }
export interface PaymentSummary { from: string; to: string; online: { captured: number; capturedCount: number; failed: number; abandoned: number }; refunded: number; gatewayFees: number; disputes: { open: number; lost: number; recovered: number }; cod: { toCollect: number; toCollectCount: number; inTransit: number; remitted: number } }
export interface CodRow { id: string; vendorOrderNumber: string; orderNumber: string; storeName: string; total: number; status: string; deliveryMode: string; codRemittedAt: string | null; codRemittanceRef: string | null; carrier: string | null; awb: string | null; updatedAt: string }
export interface WebhookRow { id: string; provider: string; eventId: string; eventType: string; receivedAt: string }
export const paymentsApi = {
  summary: (p: Params = {}) => apiGet<PaymentSummary>("/admin/payments/summary", p),
  list: (p: Params) => apiGet<Page<PaymentRow>>("/admin/payments", p),
  cod: (p: Params) => apiGet<Page<CodRow>>("/admin/payments/cod", p),
  remitted: (vendorOrderIds: string[], reference: string) => apiPost<{ updated: number; amount: number }>("/admin/payments/cod/remitted", { vendorOrderIds, reference }),
  webhooks: (provider?: string) => apiGet<WebhookRow[]>("/admin/payments/webhooks", provider ? { provider } : {}),
};

// ---------- local delivery ----------
export interface DeliveryPartner { id: string; vendorId: string | null; storeName: string | null; name: string; phone: string; vehicle: string | null; area: string | null; isActive: boolean; activePackages: number; delivered: number }
export interface LocalPackage {
  id: string; vendorOrderNumber: string; orderNumber: string; status: string; total: number; paymentMethod: string; createdAt: string; updatedAt: string; items: number;
  address: { fullName: string; phone: string; line1: string; line2?: string; city: string; postalCode: string }; vendorId: string; storeName: string;
  partnerId: string | null; partnerName: string | null; partnerPhone: string | null;
}
export type PartnerInput = { name: string; phone: string; vehicle?: string; area?: string; isActive?: boolean };
export const deliveryApi = (vendor: boolean) => {
  const base = vendor ? "/vendor/delivery" : "/admin/delivery";
  return {
    partners: () => apiGet<DeliveryPartner[]>(`${base}/partners`),
    createPartner: (d: PartnerInput) => apiPost<{ id: string }>(`${base}/partners`, d),
    updatePartner: (id: string, d: Partial<PartnerInput>) => apiPatch<{ id: string }>(`${base}/partners/${id}`, d),
    packages: (p: Params) => apiGet<Page<LocalPackage>>(`${base}/packages`, p),
    assign: (id: string, partnerId: string | null) => apiPatch<{ id: string }>(`${base}/packages/${id}/partner`, { partnerId }),
  };
};

// ---------- reports ----------
export const reportsApi = {
  list: (vendor: boolean) => apiGet<{ key: string; label: string }[]>(vendor ? "/vendor/reports" : "/admin/reports"),
  url: (vendor: boolean, key: string, p: { from?: string; to?: string; vendorId?: string }) => {
    const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString();
    return documentUrl(`${vendor ? "/vendor/reports" : "/admin/reports"}/${key}.csv${q ? `?${q}` : ""}`);
  },
};

// ---------- system ----------
export interface SystemHealth {
  checkedAt: string; app: { uptimeSeconds: number; node: string; memoryMb: number; env: string };
  services: { name: string; ok: boolean; ms: number; detail?: string; info?: string }[];
  database: { version?: string; lastMigration: number | null }; webhooks: { provider: string; at: string }[];
  queues: { staleOrders: number; unexpiredPayments: number; failedRefunds: number }; backups: string;
  integrations: { byProvider: { provider: string; failures: number; last: string }[]; recent: { id: string; provider: string; operation: string; message: string; ref: string | null; createdAt: string }[] };
}
export interface AbandonedCart { userId: string; email: string; name: string; items: number; units: number; value: number; lastActivity: string; remindedAt: string | null }
export const systemApi = {
  health: () => apiGet<SystemHealth>("/admin/system/health"),
  abandoned: (p: Params) => apiGet<Page<AbandonedCart>>("/admin/abandoned-carts", p),
};

// ---------- site ----------
export interface GeneralSettings { marketplaceName: string; tagline?: string; supportEmail?: string; supportPhone?: string; whatsapp?: string; address?: string; supportHours?: string; showMap?: boolean; companyName?: string; companyGstin?: string; grievanceOfficerName?: string; grievanceOfficerEmail?: string; grievanceOfficerPhone?: string; social?: Partial<Record<SocialNetwork, string>>; socialLinks?: { label: string; url: string; icon?: string; iconUrl?: string }[] }
export const SOCIAL_NETWORKS = ["instagram", "facebook", "youtube", "x", "linkedin", "pinterest", "telegram", "threads"] as const;
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number];
export type ContactSettings = Pick<GeneralSettings, "supportEmail" | "supportPhone" | "whatsapp" | "supportHours" | "address" | "showMap" | "socialLinks">;
export interface MaintenanceSettings { enabled: boolean; message?: string; until?: string }
export interface AnnouncementSettings { enabled: boolean; text?: string; link?: string }
export type BannerLayout = "carousel" | "grid" | "scroll" | "stack" | "list" | "mosaic";
export type BannerShape = "wide" | "landscape" | "square" | "portrait";
export type HomeSlot = "hero" | "after_categories" | "after_promises" | "after_featured" | "after_deals" | "after_new" | "after_bestsellers" | "bottom";
/** A homepage banner section. Its banners use placement `home-<id>`. */
export interface BannerSection { id: string; title?: string; subtitle?: string; layout: BannerLayout; columns: number; shape: BannerShape; slot: HomeSlot; showText: boolean; isActive: boolean }
export interface HomepageSettings { sections: BannerSection[] }
export type NavIcon = "home" | "zap" | "trending" | "star" | "book" | "tag" | "gift" | "heart" | "percent" | "grid" | "store" | "none";
export interface NavigationSettings { links: { label: string; href: string; icon?: NavIcon; highlight?: boolean }[]; showCategoryMenu: boolean; showTopCategories: boolean; showSellerLink: boolean }
export interface FooterSettings {
  columns: { title: string; links: { label: string; href: string }[] }[]; promises?: { title: string; text: string }[];
  about?: string; bottomText?: string; showNewsletter: boolean; showSocial: boolean; showContact: boolean; showPages: boolean;
}
export type CollectionTheme = "sunset" | "ocean" | "forest" | "berry" | "midnight" | "gold";
export interface CollectionPage { title?: string; subtitle?: string; theme: CollectionTheme; imageUrl?: string; spotlight?: boolean }
export type CategoryPage = Omit<CollectionPage, "spotlight"> & { key: string };
export interface CollectionsSettings { categoryPages?: CategoryPage[]; newArrivals: CollectionPage; bestSellers: CollectionPage }
export interface SiteSettings { general: GeneralSettings; maintenance: MaintenanceSettings; announcement: AnnouncementSettings; homepage: HomepageSettings; navigation: NavigationSettings; footer: FooterSettings; collections: CollectionsSettings }
export interface CmsPageRow { id: string; slug: string; title: string; seoTitle: string | null; seoDescription: string | null; isPublished: boolean; showInFooter: boolean; position: number; updatedAt: string; length: number }
export interface CmsPage extends CmsPageRow { body: string }
export interface Subscriber { id: string; email: string; status: "subscribed" | "unsubscribed"; source: string; createdAt: string; unsubscribedAt: string | null }
export const siteApi = {
  get: () => apiGet<SiteSettings>("/admin/site"),
  saveGeneral: (d: GeneralSettings) => apiPut<SiteSettings>("/admin/site/general", d),
  /** Contact page (Admin and Super Admin only). */
  contact: () => apiGet<ContactSettings>("/admin/site/contact"),
  saveContact: (d: ContactSettings) => apiPut<ContactSettings>("/admin/site/contact", d),
  saveMaintenance: (d: MaintenanceSettings) => apiPut<SiteSettings>("/admin/site/maintenance", d),
  saveAnnouncement: (d: AnnouncementSettings) => apiPut<SiteSettings>("/admin/site/announcement", d),
  saveHomepage: (d: HomepageSettings) => apiPut<SiteSettings>("/admin/site/homepage", d),
  saveNavigation: (d: NavigationSettings) => apiPut<SiteSettings>("/admin/site/navigation", d),
  saveFooter: (d: FooterSettings) => apiPut<SiteSettings>("/admin/site/footer", d),
  saveCollections: (d: CollectionsSettings) => apiPut<SiteSettings>("/admin/site/collections", d),
  pages: () => apiGet<CmsPageRow[]>("/admin/pages"),
  page: (id: string) => apiGet<CmsPage>(`/admin/pages/${id}`),
  createPage: (d: Partial<CmsPage>) => apiPost<CmsPage>("/admin/pages", d),
  updatePage: (id: string, d: Partial<CmsPage>) => apiPatch<CmsPage>(`/admin/pages/${id}`, d),
  deletePage: (id: string) => apiPost<void>(`/admin/pages/${id}/delete`),
  newsletter: (p: Params) => apiGet<Page<Subscriber> & { counts: { subscribed: number; unsubscribed: number; last30Days: number } }>("/admin/newsletter", p),
  setFeatured: (vendorId: string, d: { isFeatured: boolean; position?: number }) => apiPatch<unknown>(`/admin/vendors/${vendorId}/featured`, d),
};

// ---------- trust & safety ----------
export type DisputeStatus = "open" | "under_review" | "action_required" | "evidence_submitted" | "won" | "lost" | "closed";
export interface Dispute {
  id: string; providerDisputeId: string; providerPaymentId: string; orderId: string | null; orderNumber: string | null; contactEmail: string | null;
  amount: number; recovered: number; reasonCode: string | null; phase: string | null; status: DisputeStatus; respondBy: string | null; note: string | null; createdAt: string;
  packages: { id: string; vendorOrderNumber: string; storeName: string; total: number; vendorId: string; recovered: number }[] | null;
}
export const disputesApi = {
  list: (status?: DisputeStatus) => apiGet<Dispute[]>("/admin/disputes", status ? { status } : {}),
  update: (id: string, d: { status?: DisputeStatus; note?: string }) => apiPatch<{ id: string }>(`/admin/disputes/${id}`, d),
  recover: (id: string, d: { vendorOrderId: string; amount: number; note: string }) => apiPost<{ recovered: number }>(`/admin/disputes/${id}/recover`, d),
};
export interface ProductReportGroup { productId: string; productName: string; slug: string; productStatus: string; storeName: string; vendorId: string; reports: number; lastReport: string; items: { id: string; reason: string; details: string | null; createdAt: string }[] }
export const reportsQueueApi = {
  list: (status: "open" | "resolved" | "dismissed" = "open") => apiGet<ProductReportGroup[]>("/admin/product-reports", { status }),
  resolve: (productId: string, d: { status: "resolved" | "dismissed"; resolution: string; hideProduct?: boolean }) => apiPatch<{ resolved: number }>(`/admin/product-reports/${productId}`, d),
};
export interface PricePoint { id: string; price: number; vendorPrice: number; compareAtPrice: number | null; createdAt: string; actor: string | null }
export const priceHistoryApi = (vendor: boolean, variantId: string) => apiGet<PricePoint[]>(vendor ? `/vendor/inventory/${variantId}/prices` : `/admin/inventory/${variantId}/prices`);
export interface Agreement { id: string; version: number; title: string; body: string; summary: string | null; publishedAt: string }
export interface AgreementStatus { current: Agreement | null; acceptedVersion: number | null; acceptedAt: string | null; required: boolean; owner: boolean }
export const agreementApi = {
  mine: () => apiGet<AgreementStatus>("/vendor/agreement"),
  accept: (version: number) => apiPost<AgreementStatus>("/vendor/agreement/accept", { version, accept: true }),
  list: () => apiGet<{ id: string; version: number; title: string; summary: string | null; publishedAt: string; accepted: number; sellers: number }[]>("/admin/seller-agreements"),
  publish: (d: { title: string; body: string; summary?: string }) => apiPost<{ id: string; version: number }>("/admin/seller-agreements", d),
  current: () => apiGet<Agreement>("/seller-agreement"),
  vendor: (vendorId: string) => apiGet<{ version: number; title: string; acceptedAt: string; ip: string | null }[]>(`/admin/vendors/${vendorId}/agreement`),
};
export const riskApi = {
  review: (orderId: string, decision: "approve" | "cancel", note?: string) => apiPatch<unknown>(`/admin/orders/${orderId}/risk`, { decision, note }),
};
export const payoutApprovalApi = { approve: (id: string) => apiPost<unknown>(`/admin/finance/payouts/${id}/approve`) };
export const jobsApi = { run: (name: "product-expiry" | "late-dispatch") => apiPost<Record<string, number>>(`/admin/system/jobs/${name}/run`) };

// ---------- AI usage & feature switches ----------
export type AiFeatureKey = "aiSearch" | "aiAssistant" | "aiCompare" | "aiListing" | "aiReviewSummary" | "aiInsights" | "aiModeration";
export type MarketplaceFeatureKey = "reverseMarketplace" | "groupBuying" | "aiBargaining" | "smartCart" | "videoShopping" | "nearbySellers";
export type FeatureValues = Record<AiFeatureKey | MarketplaceFeatureKey, boolean> & { aiMonthlyBudgetUsd: number };
export interface FeatureConfig { values: FeatureValues; ai: Record<AiFeatureKey, string>; marketplace: Record<MarketplaceFeatureKey, string>; aiConfigured: boolean; model: string }
export type AiCallStatus = "ok" | "refused" | "error" | "blocked";
export interface AiCall { id: string; feature: AiFeatureKey; model: string; status: AiCallStatus; inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number; costMicros: number; latencyMs: number; iterations: number; error: string | null; createdAt: string }
export interface AiFeatureUsage { feature: AiFeatureKey; calls: number; failed: number; inputTokens: number; outputTokens: number; costMicros: number; avgLatencyMs: number }
export interface AiUsageReport {
  days: number;
  totals: { calls: number; ok: number; refused: number; errors: number; blocked: number; inputTokens: number; outputTokens: number; cacheReadTokens: number; costMicros: number; avgLatencyMs: number };
  byFeature: AiFeatureUsage[];
  byDay: { day: string; calls: number; costMicros: number }[];
  recent: { items: AiCall[]; page: number; limit: number; total: number };
  month: { spendMicros: number; budgetUsd: number };
  labels: Record<AiFeatureKey, string>;
}
export const aiAdminApi = {
  usage: (p: { days: number; page: number; limit: number }) => apiGet<AiUsageReport>("/admin/ai/usage", p),
  features: () => apiGet<FeatureConfig>("/admin/features"),
  saveFeatures: (d: Partial<FeatureValues>) => apiPut<FeatureConfig>("/admin/features", d),
};
/** Micro-dollars → "$1.23" (or "<$0.01"). */
export const usd = (micros: number) => (micros > 0 && micros < 10_000 ? "<$0.01" : `$${(micros / 1_000_000).toFixed(2)}`);

// ---------- seller shop page ----------
export type StoreSection = "banners" | "offers" | "featured" | "categories" | "new" | "bestsellers" | "deals" | "reviews";
export interface StoreDesign {
  themeColor: string; tagline: string | null; announcement: string | null; about: string; shippingPolicy: string; returnPolicy: string;
  sections: StoreSection[]; featuredProductIds: string[]; menuCategoryIds?: string[]; social: { instagram?: string; facebook?: string; youtube?: string; website?: string; whatsapp?: string };
}
export interface StoreBanner { id: string; imageUrl: string; mobileImageUrl: string | null; title: string | null; subtitle: string | null; ctaLabel: string | null; link: string | null; position: number; isActive: boolean; startsAt: string | null; endsAt: string | null; hiddenByAdmin: boolean; hiddenReason: string | null; createdAt: string }
export type StoreBannerInput = Partial<Omit<StoreBanner, "id" | "hiddenByAdmin" | "hiddenReason" | "createdAt">> & { imageUrl: string };
/** A category the shop sells in, with its number of live products. */
export interface ShopCategory { id: string; name: string; slug: string; products: number }
export const storefrontApi = {
  mine: () => apiGet<{ design: StoreDesign; banners: StoreBanner[]; categories?: ShopCategory[] }>("/vendor/storefront"),
  save: (d: Partial<StoreDesign>) => apiPut<{ design: StoreDesign; banners: StoreBanner[]; categories?: ShopCategory[] }>("/vendor/storefront", d),
  addBanner: (d: StoreBannerInput) => apiPost<{ id: string }>("/vendor/storefront/banners", d),
  updateBanner: (id: string, d: Partial<StoreBannerInput>) => apiPatch<{ id: string }>(`/vendor/storefront/banners/${id}`, d),
  removeBanner: (id: string) => apiDelete(`/vendor/storefront/banners/${id}`),
  adminBanners: (vendorId: string) => apiGet<StoreBanner[]>(`/admin/vendors/${vendorId}/storefront/banners`),
  hideBanner: (id: string, hidden: boolean, reason?: string) => apiPatch<unknown>(`/admin/storefront/banners/${id}`, { hidden, reason }),
};

// ---------- master catalog & catalog requests ----------
export type CatalogRequestType = "category" | "subcategory" | "brand" | "brand_authorization";
export type CatalogRequestStatus = "pending" | "under_review" | "revision_required" | "approved" | "rejected" | "merged" | "cancelled";
export interface CatalogRequestRow { id: string; number: string; type: CatalogRequestType; name: string; status: CatalogRequestStatus; createdAt: string; updatedAt: string; sampleProduct: string; adminNote: string | null; mapped: boolean; storeName: string; parentName: string | null; alsoRequested: number; products: number }
export interface CatalogRequestDetail extends Omit<CatalogRequestRow, "alsoRequested" | "products"> {
  vendorId: string; vendorSlug: string; parentId: string | null; brandId: string | null; brandName: string | null; description: string; imageUrl: string | null; website: string | null; reason: string;
  resolvedCategoryId: string | null; resolvedBrandId: string | null; resolvedCategoryName: string | null; resolvedBrandName: string | null; mergedIntoId: string | null; mergedIntoNumber: string | null; reviewedAt: string | null;
  history: { action: string; fromStatus: string | null; toStatus: string | null; note: string | null; actorRole: "vendor" | "admin"; createdAt: string; actor: string | null }[];
  documents: { id: string; fileName: string; contentType: string; size: number; createdAt: string }[];
  requesters: { id: string; storeName: string; createdAt: string }[];
  products: { id: string; name: string; status: string; vendorId: string }[];
}
export interface CatalogRequestInput { type: CatalogRequestType; name?: string; parentId?: string; brandId?: string; description: string; imageUrl?: string; website?: string; sampleProduct: string; reason: string; productId?: string }
export interface Similar { existing: { id: string; name: string; isActive: boolean; exact: boolean; parentName?: string | null }[]; requests: { id: string; number: string; name: string; status: string; exact: boolean }[] }
export interface MasterBrand { id: string; name: string; slug: string; description: string | null; logoUrl: string | null; website: string | null; isActive: boolean; requiresAuthorization: boolean; kind: "brand" | "generic" | "own"; ownerVendorId: string | null; createdAt: string; products: number; /** Products in any status (drafts too). */ allProducts?: number; authorized?: boolean }
export interface CategoryAttribute { id: string; categoryId: string; categoryName?: string; key: string; label: string; level: "product" | "variant"; type: "text" | "number" | "select" | "boolean"; options: string[]; unit: string | null; required: boolean; position: number }
export interface CatalogHistoryRow { id: string; action: string; fromStatus: string | null; toStatus: string | null; note: string | null; actorRole: string; createdAt: string; requestId: string; number: string; type: CatalogRequestType; name: string; storeName: string; actor: string | null }
export type CatalogDecision = { action: "approve" | "map" | "merge" | "revision" | "reject" | "review"; note?: string; name?: string; parentId?: string; description?: string; imageUrl?: string; requiresAuthorization?: boolean; categoryId?: string; brandId?: string; mergeIntoId?: string };
export const catalogApi = {
  vendor: {
    brands: () => apiGet<Page<MasterBrand>>("/vendor/catalog/brands", { limit: 100 }),
    attributes: (categoryId: string) => apiGet<CategoryAttribute[]>(`/vendor/catalog/attributes/${categoryId}`),
    similar: (type: "category" | "subcategory" | "brand", name: string, parentId?: string) => apiGet<Similar>("/vendor/catalog/similar", { type, name, ...(parentId ? { parentId } : {}) }),
    requests: (p: Params) => apiGet<Page<CatalogRequestRow>>("/vendor/catalog/requests", p),
    get: (id: string) => apiGet<CatalogRequestDetail>(`/vendor/catalog/requests/${id}`),
    create: (d: CatalogRequestInput) => apiPost<CatalogRequestDetail & { joined: boolean }>("/vendor/catalog/requests", d),
    update: (id: string, d: Partial<CatalogRequestInput>) => apiPatch<CatalogRequestDetail>(`/vendor/catalog/requests/${id}`, d),
    cancel: (id: string) => apiPost<CatalogRequestDetail>(`/vendor/catalog/requests/${id}/cancel`),
    upload: (id: string, file: File) => { const body = new FormData(); body.append("file", file); return apiPost<CatalogRequestDetail>(`/vendor/catalog/requests/${id}/documents`, body); },
    documentUrl: (id: string, docId: string) => documentUrl(`/vendor/catalog/requests/${id}/documents/${docId}`),
  },
  admin: {
    requests: (p: Params) => apiGet<Page<CatalogRequestRow>>("/admin/catalog/requests", p),
    stats: () => apiGet<{ pending: number; revisionRequired: number; approved: number; rejected: number; merged: number; openByType: Record<CatalogRequestType, number> }>("/admin/catalog/requests/stats"),
    get: (id: string) => apiGet<CatalogRequestDetail>(`/admin/catalog/requests/${id}`),
    decide: (id: string, d: CatalogDecision) => apiPatch<CatalogRequestDetail>(`/admin/catalog/requests/${id}`, d),
    similar: (type: "category" | "subcategory" | "brand", name: string, parentId?: string) => apiGet<Similar>("/admin/catalog/requests/similar", { type, name, ...(parentId ? { parentId } : {}) }),
    history: (p: Params) => apiGet<Page<CatalogHistoryRow>>("/admin/catalog/requests/history", p),
    documentUrl: (id: string, docId: string) => documentUrl(`/admin/catalog/requests/${id}/documents/${docId}`),
    brands: (p: Params) => apiGet<Page<MasterBrand>>("/admin/catalog/brands", p),
    createBrand: (d: Partial<MasterBrand>) => apiPost<{ id: string }>("/admin/catalog/brands", d),
    updateBrand: (id: string, d: Partial<MasterBrand>) => apiPatch<{ id: string }>(`/admin/catalog/brands/${id}`, d),
    authorizations: (id: string) => apiGet<{ id: string; storeName: string; approvedAt: string }[]>(`/admin/catalog/brands/${id}/authorizations`),
    revoke: (id: string, vendorId: string) => apiDelete(`/admin/catalog/brands/${id}/authorizations/${vendorId}`),
    deleteBrand: (id: string, moveTo?: string) => apiDelete<{ moved: number; movedTo: string | null; closedRequests: number }>(`/admin/catalog/brands/${id}${moveTo ? `?moveTo=${moveTo}` : ""}`),
    attributes: (categoryId?: string) => apiGet<CategoryAttribute[]>("/admin/catalog/attributes", categoryId ? { categoryId } : {}),
    createAttribute: (d: Partial<CategoryAttribute>) => apiPost<{ id: string }>("/admin/catalog/attributes", d),
    updateAttribute: (id: string, d: Partial<CategoryAttribute>) => apiPatch<{ id: string }>(`/admin/catalog/attributes/${id}`, d),
    deleteAttribute: (id: string) => apiDelete(`/admin/catalog/attributes/${id}`),
  },
};
export const REQUEST_TYPE_LABELS: Record<CatalogRequestType, string> = { category: "Category", subcategory: "Subcategory", brand: "Brand", brand_authorization: "Brand authorization" };
export const REQUEST_STATUS_COLORS: Record<CatalogRequestStatus, string> = { pending: "orange", under_review: "blue", revision_required: "gold", approved: "green", rejected: "red", merged: "purple", cancelled: "default" };

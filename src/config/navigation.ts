import type { IconType } from "react-icons";
import { FiTrendingUp, FiZap, FiAlertOctagon, FiAward, FiLifeBuoy, FiSend, FiClock, FiSliders, FiLayout, FiActivity, FiBarChart2, FiBox, FiCreditCard, FiDollarSign, FiDownload, FiFileText, FiGlobe, FiGrid, FiCpu, FiHeart, FiHelpCircle, FiImage, FiLayers, FiPieChart, FiUploadCloud, FiInbox, FiRotateCcw, FiMessageSquare, FiPercent, FiPhoneCall, FiServer, FiSettings, FiShoppingBag, FiSlash, FiStar, FiTag, FiTruck, FiUser, FiUserCheck, FiUsers } from "react-icons/fi";
import type { UserRole } from "../types/auth";

/** Live counters shown as sidebar badges (see useNavCounts). */
export type BadgeKey = "flagsOpen" | "vendorsPending" | "productsPending" | "enquiriesNew" | "commentsPending" | "ordersToFulfil" | "productsRejected" | "returnsWaiting" | "questionsWaiting" | "messagesUnread";

/** `perm`: any one of these permissions shows the item (staff: platform permissions; sellers: store.*). */
export interface NavItem { label: string; path: string; icon: IconType; roles: UserRole[]; perm?: string[]; description: string; badge?: BadgeKey; keywords?: string }
export interface NavSection { title: string; items: NavItem[] }
export interface PageMeta { title: string; description: string; section: string; icon: IconType; path: string }

const ALL: UserRole[] = ["superadmin", "admin", "staff", "vendor"];
const OPS: UserRole[] = ["superadmin", "admin", "staff"];

/** Sidebar per role. Labels change with the audience (a seller sees "My products", the platform sees "Products"). */
export const NAVIGATION: NavSection[] = [
  {
    title: "Overview",
    items: [
      { label: "Dashboard", path: "/dashboard", icon: FiGrid, roles: ALL, description: "Today's numbers and the work waiting for you", keywords: "home overview stats" },
      { label: "Analytics", path: "/analytics", icon: FiPieChart, roles: OPS, perm: ["analytics.view"], description: "Sales trends, categories, top sellers and monthly reports", keywords: "reports charts sales kpi" },
      { label: "Request center", path: "/request-center", icon: FiAlertOctagon, roles: OPS, perm: ["dashboard.view"], description: "Everything waiting on the team: approvals, disputes, escalations and tickets", keywords: "queue pending tasks inbox escalation work" },
      { label: "Seller requests", path: "/request-center/requests", icon: FiSend, roles: OPS, perm: ["requests.manage", "vendors.view"], description: "Business detail changes, GST rates, appeals, payouts and closures", keywords: "profile change appeal suspension closure gst rate commission early payout dispute" },
    ],
  },
  {
    title: "Marketplace",
    items: [
      { label: "Vendors", path: "/vendors", icon: FiShoppingBag, roles: OPS, perm: ["vendors.view"], badge: "vendorsPending", description: "Applications, KYC, store health and featured stores", keywords: "sellers stores approve kyc documents" },
      { label: "Inventory", path: "/inventory", icon: FiLayers, roles: OPS, perm: ["inventory.view"], description: "Stock levels, low stock and every stock movement", keywords: "stock warehouse low out of stock" },
      { label: "Customers", path: "/users", icon: FiUsers, roles: OPS, perm: ["customers.view"], description: "Shopper accounts and their order history", keywords: "users buyers" },
    ],
  },
  {
    title: "Catalog management",
    items: [
      { label: "Categories", path: "/categories", icon: FiTag, roles: OPS, perm: ["products.view", "categories.manage"], description: "Categories, subcategories, return policies and product tags", keywords: "taxonomy subcategory menu tags" },
      { label: "Brands", path: "/catalog/brands", icon: FiAward, roles: OPS, perm: ["products.view", "categories.manage"], description: "Master brand list and brand authorizations", keywords: "brand logo authorised dealer" },
      { label: "Product attributes", path: "/catalog/attributes", icon: FiSliders, roles: OPS, perm: ["products.view", "categories.manage"], description: "Details each category needs (size, colour, warranty…)", keywords: "specification size colour warranty field" },
      { label: "Catalog requests", path: "/catalog/requests", icon: FiInbox, roles: OPS, perm: ["products.view", "categories.manage"], description: "Seller requests for categories, subcategories and brands", keywords: "request new category brand approval" },
      { label: "Listing approvals", path: "/product/all_product", icon: FiBox, roles: OPS, perm: ["products.view"], badge: "productsPending", description: "Review listings and curate featured collections", keywords: "items approve reject products services" },
      { label: "Approval history", path: "/catalog/history", icon: FiClock, roles: OPS, perm: ["products.view", "categories.manage"], description: "Who approved, rejected or changed each catalog request", keywords: "audit log catalog" },
    ],
  },
  {
    title: "Order management",
    items: [
      { label: "Orders", path: "/orders", icon: FiBarChart2, roles: OPS, perm: ["orders.view"], description: "Every checkout, split by seller", keywords: "sales fulfilment refund shipping" },
      { label: "Local delivery", path: "/delivery", icon: FiTruck, roles: OPS, perm: ["delivery.manage"], description: "Riders and packages delivered without a courier", keywords: "rider same day fresh partner" },
      { label: "Returns & refunds", path: "/returns", icon: FiRotateCcw, roles: OPS, perm: ["returns.view"], badge: "returnsWaiting", description: "Returns, replacements, damage, disputes and refunds", keywords: "rma refund dispute exchange replacement damage" },
    ],
  },
  {
    title: "Finance",
    items: [
      { label: "Transactions", path: "/transactions", icon: FiCreditCard, roles: OPS, perm: ["payments.view"], description: "Online payments, refunds, COD collections and webhooks", keywords: "payments razorpay cod reconciliation" },
      { label: "Commission & markup", path: "/commission", icon: FiPercent, roles: OPS, perm: ["commission.manage"], description: "How the marketplace earns: commission and markup rules", keywords: "margin fee rate pricing markup" },
      { label: "Settlements & tax", path: "/finance", icon: FiDollarSign, roles: OPS, perm: ["finance.view", "tax.view"], description: "Seller balances, payouts, Route, GST and TCS/TDS", keywords: "money ledger settlement gst tcs tds invoice tax payout" },
    ],
  },
  {
    title: "Marketing",
    items: [
      { label: "Flash sales", path: "/flash-sales", icon: FiZap, roles: OPS, perm: ["coupons.manage", "products.moderate"], description: "Time-boxed sales sellers join with a lower price", keywords: "flash sale deal lightning festival offer countdown" },
      { label: "Sponsored products", path: "/sponsored", icon: FiTrendingUp, roles: OPS, perm: ["coupons.manage", "finance.view"], description: "Seller ad campaigns, ad income and policy stops", keywords: "ads advertising promoted sponsored cpc campaign" },
      { label: "Coupons", path: "/coupons", icon: FiPercent, roles: OPS, perm: ["coupons.view", "coupons.manage"], description: "Platform-funded discount codes", keywords: "discount promo code" },
      { label: "Banners", path: "/banners", icon: FiImage, roles: OPS, perm: ["content.view", "content.manage"], description: "Homepage banner sections and promo images", keywords: "slider hero campaign homepage layout grid section carousel list" },
      { label: "Blog", path: "/blogs/all_blogs", icon: FiFileText, roles: OPS, perm: ["content.view", "content.manage"], description: "Stories, recipes and guides", keywords: "posts articles content" },
      { label: "Comments", path: "/blogs/blog_coments", icon: FiMessageSquare, roles: OPS, perm: ["content.moderate"], badge: "commentsPending", description: "Approve blog comments before they go live", keywords: "moderation" },
      { label: "Reviews", path: "/product/product_reviews", icon: FiStar, roles: OPS, perm: ["content.moderate"], description: "Hide abusive or fake product reviews", keywords: "ratings moderation" },
      { label: "Product questions", path: "/questions", icon: FiHelpCircle, roles: OPS, perm: ["content.moderate"], description: "Shopper questions and seller answers", keywords: "q&a faq ask" },
      { label: "Moderation", path: "/moderation", icon: FiCpu, roles: OPS, perm: ["content.moderate", "products.moderate"], badge: "flagsOpen", description: "AI-flagged content and listings reported by customers", keywords: "spam abuse fake flagged report counterfeit prohibited" },
    ],
  },
  {
    title: "Administration",
    items: [
      { label: "Support tickets", path: "/support", icon: FiLifeBuoy, roles: OPS, perm: ["support.manage"], description: "Customer and seller tickets: reply, assign, prioritise, lock", keywords: "help desk complaint ticket customer seller chat" },
      { label: "Contact form", path: "/enquiries", icon: FiInbox, roles: OPS, perm: ["enquiries.manage"], badge: "enquiriesNew", description: "Messages from the storefront contact form", keywords: "contact inbox enquiries customer support" },
      { label: "Reports", path: "/reports", icon: FiDownload, roles: OPS, perm: ["reports.export", "customers.view"], description: "CSV downloads for any period and abandoned carts", keywords: "export excel csv download abandoned cart" },
      { label: "Contact page", path: "/contact-page", icon: FiPhoneCall, roles: ["superadmin", "admin"], description: "Email, phone, WhatsApp, hours, address, map and social links shown on the shop", keywords: "contact us social media instagram facebook youtube twitter linkedin whatsapp phone email address map hours" },
      { label: "Website", path: "/site", icon: FiGlobe, roles: OPS, perm: ["settings.manage"], description: "Store details, header menu, footer, collection pages, maintenance and newsletter", keywords: "cms pages policy maintenance newsletter footer seo navigation menu header links theme new arrivals best sellers" },
      { label: "Email suppressions", path: "/email-suppressions", icon: FiSlash, roles: OPS, perm: ["enquiries.manage", "email.manage"], description: "Addresses we never email", keywords: "bounce spam block" },
      { label: "Team & roles", path: "/staff", icon: FiUserCheck, roles: OPS, perm: ["staff.manage", "roles.manage"], description: "Staff accounts and what each can do", keywords: "admins support permissions" },
      { label: "Audit log", path: "/audit-log", icon: FiActivity, roles: OPS, perm: ["audit.view"], description: "Who did what, and when", keywords: "security history trail" },
      { label: "AI & features", path: "/ai", icon: FiSliders, roles: OPS, perm: ["settings.manage", "platform.view"], description: "AI usage, cost, activity log, monthly budget and feature switches", keywords: "ai tokens cost budget claude model flags experimental toggle" },
      { label: "System health", path: "/system", icon: FiHeart, roles: OPS, perm: ["platform.view"], description: "Database, payments, courier and email status", keywords: "uptime status monitoring backup" },
      { label: "Platform settings", path: "/platform", icon: FiServer, roles: OPS, perm: ["platform.view"], description: "How the marketplace is configured", keywords: "config environment integrations" },
    ],
  },
  {
    title: "My store",
    items: [
      { label: "My listings", path: "/product/all_product", icon: FiBox, roles: ["vendor"], perm: ["store.products"], badge: "productsRejected", description: "Products, stock and local services", keywords: "items add services products" },
      { label: "Catalog requests", path: "/catalog/my-requests", icon: FiInbox, roles: ["vendor"], perm: ["store.products"], description: "Ask for a new category, subcategory or brand", keywords: "request category brand missing" },
      { label: "Inventory", path: "/inventory", icon: FiLayers, roles: ["vendor"], perm: ["store.products"], description: "Stock levels, what's running out and every stock change", keywords: "stock low adjust" },
      { label: "My orders", path: "/orders", icon: FiBarChart2, roles: ["vendor"], perm: ["store.orders"], badge: "ordersToFulfil", description: "Confirm, pack and ship your orders", keywords: "fulfil ship courier" },
      { label: "Local delivery", path: "/delivery", icon: FiTruck, roles: ["vendor"], perm: ["store.orders"], description: "Your riders and local-only packages", keywords: "rider fresh same day" },
      { label: "Returns", path: "/returns", icon: FiRotateCcw, roles: ["vendor"], perm: ["store.returns"], badge: "returnsWaiting", description: "Approve returns, track pickups and inspect items", keywords: "rma refund" },
      { label: "Messages", path: "/messages", icon: FiMessageSquare, roles: ["vendor"], perm: ["store.messages"], badge: "messagesUnread", description: "Chat with shoppers about customization, sizes and delivery", keywords: "chat inbox message customer customize custom made to order" },
      { label: "Customer questions", path: "/questions", icon: FiHelpCircle, roles: ["vendor"], perm: ["store.questions"], badge: "questionsWaiting", description: "Answer shoppers before they buy", keywords: "q&a ask" },
      { label: "Analytics", path: "/analytics", icon: FiPieChart, roles: ["vendor"], perm: ["store.analytics"], description: "Sales, best sellers, returns and stock to watch", keywords: "reports charts" },
      { label: "Reports", path: "/reports", icon: FiDownload, roles: ["vendor"], perm: ["store.analytics", "store.finance"], description: "Download orders, stock, returns and ledger as CSV", keywords: "export excel csv" },
      { label: "Bulk tools", path: "/store/bulk", icon: FiUploadCloud, roles: ["vendor"], perm: ["store.products"], description: "Import products and update prices or stock from a spreadsheet", keywords: "csv excel import upload" },
      { label: "Flash sales", path: "/flash-sales", icon: FiZap, roles: ["vendor"], perm: ["store.products"], description: "Join marketplace sales with a lower price", keywords: "flash sale deal discount festival" },
      { label: "Sponsored products", path: "/sponsored", icon: FiTrendingUp, roles: ["vendor"], perm: ["store.products"], description: "Promote your listings in search and categories", keywords: "ads advertising promote boost campaign" },
      { label: "Store coupons", path: "/store/coupons", icon: FiPercent, roles: ["vendor"], perm: ["store.coupons"], description: "Discounts on your own products", keywords: "promo code" },
      { label: "Customer reviews", path: "/store/reviews", icon: FiStar, roles: ["vendor"], perm: ["store.reviews"], description: "Read and reply to reviews", keywords: "ratings reply" },
      { label: "Earnings & payouts", path: "/store/earnings", icon: FiDollarSign, roles: ["vendor"], perm: ["store.finance"], description: "Balance, ledger and bank transfers", keywords: "money withdraw" },
      { label: "My shop page", path: "/store/shop", icon: FiLayout, roles: ["vendor"], perm: ["store.settings"], description: "Design your own shop: colour, banners, offers and sections", keywords: "storefront banner theme design customize shop page" },
      { label: "Store profile", path: "/store/profile", icon: FiShoppingBag, roles: ["vendor"], perm: ["store.settings"], description: "Store details, KYC, local delivery and bank account", keywords: "settings bank logo kyc pincode" },
      { label: "Requests", path: "/requests", icon: FiSend, roles: ["vendor"], perm: ["store.support"], description: "Ask for changes you can't make yourself: business details, GST rate, category, payouts, appeals", keywords: "profile change name address gst rate commission early payout dispute appeal close account" },
      { label: "Support", path: "/support", icon: FiLifeBuoy, roles: ["vendor"], perm: ["store.support"], description: "Customer tickets about your packages, and help from the marketplace", keywords: "help ticket complaint customer message" },
      { label: "Store team", path: "/store/team", icon: FiUsers, roles: ["vendor"], perm: ["store.team"], description: "Invite staff to help run your store", keywords: "staff members invite packer manager" },
    ],
  },
  { title: "Account", items: [{ label: "Settings", path: "/settings", icon: FiSettings, roles: ALL, description: "Profile, password, two-factor sign-in and devices", keywords: "security password 2fa mfa profile name phone photo avatar sessions devices" }] },
];

export const navFor = (role: UserRole, permissions: string[] = []) =>
  NAVIGATION.map((s) => ({ ...s, items: s.items.filter((i) => i.roles.includes(role) && (!i.perm || i.perm.some((p) => permissions.includes(p)))) })).filter((s) => s.items.length);

// Pages reached from inside another page rather than the sidebar.
const DETAIL_PAGES: { match: RegExp; meta: Omit<PageMeta, "path">; parent: string }[] = [
  { match: /^\/users\/[^/]+$/, parent: "/users", meta: { title: "Customer profile", description: "Account details and purchase history", section: "Marketplace", icon: FiUser } },
];

/** Title, description and breadcrumb for the page at `pathname`, as this role sees it. */
export function pageMetaFor(pathname: string, role: UserRole, permissions: string[] = []): PageMeta & { parent?: PageMeta } {
  const sections = navFor(role, permissions);
  const find = (path: string): PageMeta | undefined => {
    for (const s of sections) for (const i of s.items) if (path === i.path || path.startsWith(`${i.path}/`)) return { title: i.label, description: i.description, section: s.title, icon: i.icon, path: i.path };
    return undefined;
  };
  const detail = DETAIL_PAGES.find((d) => d.match.test(pathname));
  if (detail) return { ...detail.meta, path: pathname, parent: find(detail.parent) };
  return find(pathname) ?? { title: "Workspace", description: "", section: "", icon: FiGrid, path: pathname };
}

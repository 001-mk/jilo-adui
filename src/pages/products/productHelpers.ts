import { isService } from "../../config/departments";
import type { Product, Variant } from "../../api/admin";
import { PROJECT } from "../../config/project";

export const LOW_STOCK = 5;
export type Flag = "isFeatured" | "isNewArrival" | "isPopular" | "isBestDeal";
export const FLAGS: [Flag, string, string][] = [["isFeatured", "Featured", "Home page hero and featured rows"], ["isNewArrival", "New arrival", "The New arrivals collection"], ["isPopular", "Top selling", "The Top selling collection"], ["isBestDeal", "Best deal", "The Best deals / offers collection"]];

export const liveVariants = (p: Product) => p.variants.filter((v) => v.isActive !== false);
export const stockOf = (p: Product) => liveVariants(p).reduce((n, v) => n + (v.stock || 0), 0);
/** out = nothing can be bought, low = some variant is at the low-stock line. Matches the API's stock filter. */
export const stockState = (p: Product): "out" | "low" | "ok" => {
  const vs = liveVariants(p);
  if (!vs.some((v) => v.stock > 0)) return "out";
  return vs.some((v) => v.stock <= LOW_STOCK) ? "low" : "ok";
};
export const discountOf = (v: Pick<Variant, "price" | "compareAtPrice">) => (v.compareAtPrice && v.compareAtPrice > v.price ? Math.round((1 - v.price / v.compareAtPrice) * 100) : 0);
export const maxDiscount = (p: Product) => Math.max(0, ...liveVariants(p).map(discountOf));
export const shopUrl = (p: Product) => (PROJECT.storefrontUrl ? `${PROJECT.storefrontUrl}/products?product_id=${encodeURIComponent(p.slug)}` : null);
export const waitingFor = (iso: string) => {
  const hours = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  if (hours < 1) return "under an hour";
  if (hours < 48) return `${Math.round(hours)} hour${Math.round(hours) === 1 ? "" : "s"}`;
  return `${Math.round(hours / 24)} days`;
};

/** What a moderator should look at before approving. Nothing here blocks approval; it guides it. */
export const reviewChecks = (p: Product) => isService(p.specs?.market_department) ? [
  { ok: Boolean(p.specs?.service_area?.trim()), label: "Area served" },
  { ok: Boolean(p.description?.trim()), label: "Service description" },
  { ok: p.images.length > 0, label: "Work samples" },
] : [
  { ok: p.images.length >= 2, label: p.images.length ? `${p.images.length} photo${p.images.length === 1 ? "" : "s"} (2+ recommended)` : "No photos" },
  { ok: p.description.length >= 100, label: `Description is ${p.description.length} characters (100+ recommended)` },
  { ok: Boolean(p.shortDescription), label: p.shortDescription ? "Has a short description for listing cards" : "No short description for listing cards" },
  { ok: p.variants.every((v) => v.price > 0), label: p.variants.every((v) => v.price > 0) ? "Every variant has a price" : "A variant is priced at ₹0" },
  { ok: p.variants.every((v) => v.weightGrams), label: p.variants.every((v) => v.weightGrams) ? "Packed weight set for courier rates" : "Packed weight missing on a variant (needed for courier rates)" },
  { ok: Number(p.taxRate) > 0, label: Number(p.taxRate) > 0 ? `GST ${p.taxRate}%` : "GST is 0% — only right for exempt goods" },
  { ok: stockOf(p) > 0, label: stockOf(p) > 0 ? `${stockOf(p)} units in stock` : "No stock" },
];

import type { Banner } from "../../api/admin";
import type { BannerLayout, BannerSection, BannerShape, HomeSlot } from "../../api/operations";

export const SLOT_LABELS: Record<HomeSlot, string> = {
  hero: "Top of the page (hero)",
  after_categories: "After categories",
  after_promises: "After the delivery & payment strip",
  after_featured: "After Featured products",
  after_deals: "After Best deals",
  after_new: "After New arrivals",
  after_bestsellers: "After Best sellers",
  bottom: "Bottom of the page",
};
export const LAYOUT_LABELS: Record<BannerLayout, { label: string; hint: string }> = {
  carousel: { label: "Slider", hint: "Slides automatically; columns = banners visible at once" },
  grid: { label: "Grid", hint: "Rows of equal tiles; columns = tiles per row" },
  scroll: { label: "Horizontal", hint: "One row that scrolls sideways (swipe on phones)" },
  stack: { label: "Vertical", hint: "Full-width banners one under another" },
  list: { label: "List", hint: "Image with title, subtitle and button beside it" },
  mosaic: { label: "Mosaic", hint: "One big banner with smaller ones beside it" },
};
export const SHAPE_LABELS: Record<BannerShape, string> = { wide: "Wide (3:1)", landscape: "Landscape (16:9)", square: "Square", portrait: "Vertical (3:4)" };
/** Image size to upload for each shape (what the shop crops to with object-fit: cover). */
export const SHAPE_SIZES: Record<BannerShape, string> = { wide: "1920 × 640 px", landscape: "1280 × 720 px", square: "1080 × 1080 px", portrait: "900 × 1200 px" };
export const SHAPE_RATIO: Record<BannerShape, string> = { wide: "3 / 1", landscape: "16 / 9", square: "1 / 1", portrait: "3 / 4" };

export const placementFor = (s: Pick<BannerSection, "id">) => `home-${s.id}`;

/** Sections in the order the shop draws them: by slot, then their order within the slot. */
export const orderSections = (sections: BannerSection[]) => {
  const slots = Object.keys(SLOT_LABELS) as HomeSlot[];
  return sections.map((s, i) => ({ s, i })).sort((a, b) => slots.indexOf(a.s.slot) - slots.indexOf(b.s.slot) || a.i - b.i);
};

/** Same rule as GET /banners: switched on and inside its start/end window. */
export const isLiveNow = (b: Pick<Banner, "isActive" | "startsAt" | "endsAt">, now = Date.now()) =>
  b.isActive && !(b.startsAt && new Date(b.startsAt).getTime() > now) && !(b.endsAt && new Date(b.endsAt).getTime() < now);

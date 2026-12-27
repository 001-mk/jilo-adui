import type { Variant } from "../../api/admin";

export const garments = ["T-shirt", "Shirt", "Jeans", "Trousers"];
export const views = ["Front", "Back", "Left", "Right", "Top", "Fabric", "Detail"];
export const dimensions = ["Chest", "Shoulder", "Sleeve", "Waist", "Hip", "Length"] as const;
export type Measurements = Partial<Record<typeof dimensions[number], number | null>>;
export interface Fashion {
  garment: string;
  model?: string;
  fabric?: string;
  gsm?: number | null;
  pattern?: string;
  fit?: string;
  sleeve?: string;
  photos: Record<string, string>;
  sizes: Record<string, Measurements>;
}

export const emptyFashion = (): Fashion => ({ garment: "", photos: {}, sizes: {} });
export const upper = (garment: string) => garment === "T-shirt" || garment === "Shirt";
export const measures = (garment: string) => dimensions.filter(d =>
  d === "Length" || upper(garment) === ["Chest", "Shoulder", "Sleeve"].includes(d));

type Option = Pick<Variant, "attributes" | "isActive">;
export function garmentSizes(variants: Option[] = []) {
  const labels = variants.filter(v => v?.isActive !== false).map(v =>
    Object.entries(v?.attributes ?? {}).find(([key]) => key.trim().toLowerCase() === "size")?.[1]?.trim() || "One size");
  return [...new Set(labels.length ? labels : ["One size"])];
}

export function fashionIssue(f: Fashion, images: string[], sizes: string[]) {
  if (!f.garment) return;
  const assigned = images.map(url => f.photos[url]);
  for (const view of ["Front", "Back"]) {
    if (assigned.filter(v => v === view).length !== 1) return `Assign exactly one ${view.toLowerCase()} photo.`;
  }
  if (!f.model || !f.fabric?.trim() || !f.fit) return "Choose a model and fit, and enter the fabric.";
  for (const size of sizes) {
    const row = f.sizes[size];
    const required = upper(f.garment) ? row?.Chest : row?.Waist;
    if (!required || !row?.Length) return `Enter ${upper(f.garment) ? "chest" : "waist"} and length for ${size} in centimetres.`;
  }
}

// Catalog specs accept at most 40 string fields, each up to 200 characters.
// Bind views to URLs while editing, then save them in gallery order without duplicating URLs.
export function fashionSpecs(f: Fashion, images: string[], sizes: string[]) {
  if (!f.garment) return {};
  const specs: Record<string, string> = { fashion_garment: f.garment };
  const values = { model: f.model, fabric: f.fabric, gsm: f.gsm, pattern: f.pattern, fit: f.fit,
    sleeve: upper(f.garment) ? f.sleeve : undefined, views: images.map(url => f.photos[url] || "Detail").join(", ") };
  for (const [key, value] of Object.entries(values)) {
    if (value != null && String(value).trim()) specs["fashion_" + key] = String(value).trim();
  }
  sizes.forEach((size, i) => {
    const row = f.sizes[size];
    const entries = measures(f.garment).flatMap(d => {
      const n = row?.[d];
      if (n == null) return [];
      if (!Number.isFinite(n) || n <= 0 || n > 500) throw new Error(`${size} · ${d} must be above 0 and at most 500 cm.`);
      return [`${d} ${n}`];
    });
    if (entries.length) specs[`fashion_cm_${i + 1}`] = size + " — " + entries.join(", ");
  });
  if (f.gsm != null && (!Number.isInteger(f.gsm) || f.gsm <= 0)) throw new Error("GSM must be a positive whole number.");
  if (Object.values(specs).some(v => v.length > 200)) throw new Error("Shorten the garment details to 200 characters per field.");
  return specs;
}

export function readFashion(specs: Record<string, string> = {}, images: string[]): Fashion {
  const garment = specs.fashion_garment;
  if (!garments.includes(garment)) return emptyFashion();
  const labels = specs.fashion_views?.split(", ") ?? [];
  const sizes: Record<string, Measurements> = Object.create(null);
  for (const [key, value] of Object.entries(specs)) {
    if (!/^fashion_cm_\d+$/.test(key)) continue;
    const split = value.lastIndexOf(" — ");
    if (split < 1) continue;
    const row: Measurements = {};
    for (const pair of value.slice(split + 3).split(", ")) {
      const [name, n] = pair.split(" ");
      const dim = dimensions.find(d => d === name);
      if (dim && Number.isFinite(Number(n))) row[dim] = Number(n);
    }
    sizes[value.slice(0, split)] = row;
  }
  return {
    garment, model: specs.fashion_model, fabric: specs.fashion_fabric, fit: specs.fashion_fit,
    pattern: specs.fashion_pattern, sleeve: specs.fashion_sleeve, gsm: Number(specs.fashion_gsm) || undefined,
    photos: Object.fromEntries(images.map((url, i) => [url, labels[i] ?? "Detail"])), sizes,
  };
}

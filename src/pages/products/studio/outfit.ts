import type { Product } from "../../../api/admin";
import { readFashion, upper, type Fashion } from "../fashion";

export type ModelGender = "female" | "male";
export type Slot = "top" | "bottom";
export interface Piece {
  garment: string;
  front?: string;
  back?: string;
  sleeve?: string;
}
export interface Selection extends Piece {
  product: Product;
}
export type Outfit = Partial<Record<Slot, Selection>>;
export type Assignment = { id: string; model: string; garment: string };

export function previewPiece(f: Fashion, images: string[]): Piece {
  const find = (view: string) => images.find(url => f.photos[url] === view);
  return { garment: f.garment, sleeve: f.sleeve, front: find("Front") ?? images.find(url => f.photos[url] !== "Back"), back: find("Back") };
}

export function assignView(photos: Fashion["photos"], url: string, view: string) {
  const next = { ...photos };
  if (view === "Front" || view === "Back") {
    const previous = Object.keys(next).find(key => next[key] === view);
    if (previous) next[previous] = photos[url] || "Detail";
  }
  next[url] = view;
  return next;
}

export function suggestedGarment(p: Product) {
  const saved = readFashion(p.specs, []).garment;
  if (saved) return saved;
  const name = p.name + " " + (p.category?.name ?? "");
  if (/\bjeans\b/i.test(name)) return "Jeans";
  if (/\b(pants?|trousers?|chinos?)\b/i.test(name)) return "Trousers";
  if (/\b(t[ -]?shirts?|tees?)\b/i.test(name)) return "T-shirt";
  if (/\bshirts?\b/i.test(name)) return "Shirt";
  return "";
}

export function placeProduct(outfit: Outfit, product: Product, garment: string): Outfit {
  const urls = product.images.map(i => i.url);
  const piece = previewPiece({ ...readFashion(product.specs, urls), garment }, urls);
  const next = { ...outfit };
  if (next.top?.product.id === product.id) delete next.top;
  if (next.bottom?.product.id === product.id) delete next.bottom;
  next[upper(garment) ? "top" : "bottom"] = { ...piece, product };
  return next;
}

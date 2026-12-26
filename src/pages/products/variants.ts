import type { Variant } from "../../api/admin";

/** A variant row as the product form holds it: prices in rupees. */
export type FormVariant = Omit<Variant, "price" | "compareAtPrice"> & { price: number; compareAtPrice?: number | null };
/** One option a shopper picks (Colour, Size, Weight…) and the values this product comes in. */
export type VariantOption = { name: string; values: string[] };

export const emptyVariant: Partial<FormVariant> = { isActive: true, stock: 0 };

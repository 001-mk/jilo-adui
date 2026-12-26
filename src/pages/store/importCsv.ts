import Papa from "papaparse";

export function parseCsv(text: string): Record<string, string>[] {
  const { data, errors } = Papa.parse<string[]>(text, { delimiter: ",", skipEmptyLines: "greedy" });
  if (errors.length) throw new Error(`Invalid CSV. ${errors[0].message}`);
  const [header, ...rows] = data;
  if (!header || !rows.length) throw new Error("Keep the header and include at least one data row.");
  const keys = header.map((key) => key.trim().toLowerCase().replace(/\s+/g, "_"));
  if (keys.includes("") || new Set(keys).size !== keys.length) throw new Error("Each column needs a unique, non-empty heading.");
  if (!keys.includes("sku")) throw new Error("Include the SKU column from the template.");
  const seen = new Set<string>();
  return rows.map((fields, index) => {
    const label = `Row ${index + 2}`;
    if (fields.length !== keys.length) throw new Error(`${label} needs ${keys.length} columns. Quote values containing commas.`);
    const row = Object.fromEntries(keys.map((key, i) => [key, fields[i].trim()]));
    // Reverse the spreadsheet escape added by safeCell for leading hyphens.
    row.sku = row.sku.replace(/^'(?=-)/, "");
    if (!/^[A-Za-z0-9._-]{1,64}$/.test(row.sku)) throw new Error(`${label} needs a SKU of 1–64 letters, digits, dots, underscores or hyphens.`);
    const sku = row.sku.toUpperCase();
    if (seen.has(sku)) throw new Error(`${label} repeats SKU ${row.sku}.`);
    seen.add(sku);
    return row;
  });
}

/** Accept plain, Indian and international digit grouping. Convert without floating-point rounding. */
export function rupeesToPaise(value?: string) {
  if (!value?.trim()) return undefined;
  const amount = value.trim().replace(/^₹\s*/, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(amount)) return null;
  const [whole, fraction = ""] = amount.replace(/,/g, "").split(".");
  const paise = Number(whole + fraction.padEnd(2, "0"));
  return paise <= 10_000_000_000 ? paise : null;
}

export function wholeNumber(value: string | undefined, min: number, max: number, label: string) {
  if (!value) return undefined;
  const n = Number(value);
  if (!/^\d+$/.test(value) || n < min || n > max) throw new Error(`${label} must be a whole number between ${min} and ${max}.`);
  return n;
}

export function gstRate(value: string | undefined, row: number) {
  if (!value) return 0;
  if (!/^\d+(?:\.\d{1,2})?$/.test(value) || Number(value) > 100) throw new Error(`Row ${row} needs a GST percentage between 0 and 100 with at most two decimal places.`);
  return Number(value);
}

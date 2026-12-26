/** Minimal RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF). First row = headers, lower-cased. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let row: string[] = []; let field = ""; let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = ""; if (row.some((v) => v.trim() !== "")) rows.push(row); row = [];
    } else field += c;
  }
  row.push(field); if (row.some((v) => v.trim() !== "")) rows.push(row);
  const [head, ...body] = rows;
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

/** Rupee text ("1,299.50") → paise; empty → undefined; invalid → null. */
export const rupeesToPaise = (v: string | undefined): number | undefined | null => {
  if (v === undefined || v === "") return undefined;
  const n = Number(v.replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

/**
 * Text a spreadsheet would run as a formula (=, +, -, @, tab, CR) gets a leading apostrophe.
 * Plain numbers (including negative amounts like -12.50) are left alone.
 */
export const safeCell = (text: string) => (/^[=+\-@\t\r]/.test(text) && !/^[+-]?\d+(\.\d+)?$/.test(text) ? `'${text}` : text);

/** Downloads text as a UTF-8 CSV with a byte-order mark, so Excel shows ₹ and Indian scripts correctly. */
export const downloadText = (filename: string, text: string) => {
  const url = URL.createObjectURL(new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  // Revoking at once can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Loads every page of a paged list (for exports), up to `max` rows. */
export async function fetchAll<T>(load: (page: number, limit: number) => Promise<{ items: T[]; total: number }>, max = 5000): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; rows.length < max; page++) {
    const r = await load(page, 100);
    rows.push(...r.items);
    if (!r.items.length || rows.length >= r.total) break;
  }
  return rows.slice(0, max);
}

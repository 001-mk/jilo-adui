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

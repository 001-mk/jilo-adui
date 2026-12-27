import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Modal, Space, Table, Tag, Upload, message } from "../../ui";
import { FiDownload, FiUpload } from "react-icons/fi";
import { money, vendorApi, type Category } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { bulkApi, type BulkCreateResult, type BulkPriceStockResult } from "../../api/commerce";
import { PageHero } from "../../components/ui";
import { downloadText, safeCell } from "../../helper/csv";
import { gstRate, parseCsv, rupeesToPaise, wholeNumber } from "./importCsv";

const csvCell = (v: unknown) => { const s = safeCell(String(v ?? "")); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCsv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\n");
const readFile = (file: File) => file.text();

const PRODUCT_COLUMNS = ["name", "category", "brand", "hsn_code", "gst_percent", "short_description", "description", "tags", "variant", "sku", "price", "mrp", "stock", "weight_grams"];

type Node = Pick<Category, "id" | "name"> & { children?: Node[] };
/** Full paths ("Food > Pickles > Mango"), so deeper subcategories keep their parents. */
const flatten = (nodes: Node[], parent = ""): { id: string; label: string }[] =>
  nodes.flatMap((n) => { const label = (parent ? `${parent} > ` : "") + n.name; return [{ id: n.id, label }, ...flatten(n.children ?? [], label)]; });

type Current = { sku: string; product: string; variant: string; price: number; mrp: number | null; stock: number };
type Change = { sku: string; product: string; price?: [number, number]; mrp?: [number | null, number]; stock?: [number, number] };
/** Every SKU of the seller with its current price (as entered), MRP and stock. */
async function currentSkus(): Promise<Map<string, Current>> {
  const map = new Map<string, Current>();
  for (let page = 1; ; page++) {
    const res = await vendorApi.products.list({ department: "products", page, limit: 100, sort: "name" });
    res.items.filter((p) => p.status !== "archived").forEach((p) => p.variants.forEach((v) => map.set(v.sku.toUpperCase(), { sku: v.sku, product: p.name, variant: v.title, price: v.vendorPrice ?? v.price, mrp: v.compareAtPrice ?? null, stock: v.stock })));
    if (!res.items.length || page >= res.totalPages) break;
  }
  return map;
}

/** Spreadsheet tools for sellers: price/stock updates by SKU, and importing new products as drafts. */
export default function BulkTools() {
  const client = useQueryClient();
  const categories = useQuery({ queryKey: ["category-tree"], queryFn: vendorApi.categories, staleTime: 5 * 60_000 });
  const [stockResult, setStockResult] = useState<BulkPriceStockResult | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importResult, setImportResult] = useState<BulkCreateResult | null>(null);
  const [busy, setBusy] = useState<"export" | "stock" | "import" | null>(null);
  const [review, setReview] = useState<{ changes: Change[]; unchanged: number; notFound: string[]; payload: { sku: string; price?: number; compareAtPrice?: number; stock?: number }[] } | null>(null);
  const [applying, setApplying] = useState(false);

  const exportCurrent = async () => {
    setBusy("export");
    try {
      const rows: unknown[][] = [["sku", "product", "variant", "price", "mrp", "stock"]];
      for (const v of (await currentSkus()).values()) {
        rows.push([v.sku, v.product, v.variant, (v.price / 100).toFixed(2), v.mrp ? (v.mrp / 100).toFixed(2) : "", v.stock]);
      }
      downloadText("my-prices-and-stock.csv", toCsv(rows));
    } catch (e) { message.error(getAuthError(e)); } finally { setBusy(null); }
  };

  const uploadStock = async (file: File) => {
    setBusy("stock"); setStockResult(null);
    try {
      const rows = parseCsv(await readFile(file));
      if (!["stock", "price", "mrp"].some((key) => key in rows[0])) throw new Error("Include a stock, price or MRP column.");
      const bad: string[] = [];
      const payload = rows.map((r, i) => {
        const price = rupeesToPaise(r.price); const mrp = rupeesToPaise(r.mrp); const stock = wholeNumber(r.stock, 0, 1_000_000, `Row ${i + 2} stock`);
        if (price === null || mrp === null) bad.push(`Row ${i + 2} (${r.sku}): enter price and MRP in rupees with up to two decimal places`);
        return { sku: r.sku, ...(price !== undefined && price !== null ? { price } : {}), ...(mrp !== undefined && mrp !== null ? { compareAtPrice: mrp } : {}), ...(stock !== undefined ? { stock } : {}) };
      });
      if (bad.length) { message.error(`${bad.length} problem${bad.length === 1 ? "" : "s"} in the file`); setStockResult({ updated: 0, notFound: [], errors: bad.slice(0, 50).map((e) => ({ sku: "", error: e })) }); return; }
      // Compare with what's in the store now, so the seller sees exactly what will change before saving.
      const now = await currentSkus();
      const changes: Change[] = []; const notFound: string[] = []; let unchanged = 0; const changed: typeof payload = [];
      for (const r of payload) {
        const cur = now.get(r.sku.toUpperCase());
        if (!cur) { notFound.push(r.sku); continue; }
        const c: Change = { sku: cur.sku, product: `${cur.product} · ${cur.variant}` };
        if (r.price !== undefined && r.price !== cur.price) c.price = [cur.price, r.price];
        if (r.compareAtPrice !== undefined && r.compareAtPrice !== (cur.mrp ?? 0)) c.mrp = [cur.mrp, r.compareAtPrice];
        if (r.stock !== undefined && r.stock !== cur.stock) c.stock = [cur.stock, r.stock];
        const price = r.price ?? cur.price; const mrp = r.compareAtPrice ?? cur.mrp;
        if (mrp && price > mrp) { bad.push(`${cur.sku}: MRP (${money(mrp)}) is below the price (${money(price)})`); continue; }
        if (c.price || c.mrp || c.stock) {
          changes.push(c);
          // A price-only edit must not overwrite sales made after the preview loaded.
          changed.push({
            sku: cur.sku,
            ...(c.price && { price: c.price[1] }),
            ...(c.mrp && { compareAtPrice: c.mrp[1] }),
            ...(c.stock && { stock: c.stock[1] }),
          });
        } else unchanged++;
      }
      if (changes.length > 2000) bad.push("Update at most 2,000 SKUs at a time.");
      if (bad.length) { setStockResult({ updated: 0, notFound: [], errors: bad.slice(0, 50).map((e) => ({ sku: "", error: e })) }); message.error("Fix the problems listed and upload again"); return; }
      if (!changes.length) { message.info(notFound.length ? "Nothing to change: the SKUs in the file aren't in your store or already match" : "Nothing to change: everything already matches"); setStockResult({ updated: 0, notFound, errors: [] }); return; }
      setReview({ changes, unchanged, notFound, payload: changed });
    } catch (e) { message.error(getAuthError(e)); } finally { setBusy(null); }
  };

  const applyReview = async () => {
    if (!review) return;
    setApplying(true);
    try {
      const res = await bulkApi.priceStock(review.payload);
      setStockResult({ ...res, notFound: [...new Set([...res.notFound, ...review.notFound])] });
      if (res.updated) { message.success(`${res.updated} SKU${res.updated === 1 ? "" : "s"} updated`); ["products", "vendor-products", "inventory"].forEach((k) => client.invalidateQueries({ queryKey: [k] })); }
      setReview(null);
    } catch (e) { message.error(getAuthError(e)); } finally { setApplying(false); }
  };
  const arrow = (pair: [number | null, number] | undefined, fmt: (v: number) => string) => pair ? <span>{pair[0] === null ? "—" : fmt(pair[0])} → <strong>{fmt(pair[1])}</strong></span> : <small className="modal-copy">no change</small>;

  const uploadProducts = async (file: File) => {
    setBusy("import"); setImportErrors([]); setImportResult(null);
    try {
      const cats = flatten(categories.data ?? []);
      const findCat = (name: string) => { const n = name.trim().toLowerCase(); return cats.find((c) => c.label.toLowerCase() === n) ?? cats.find((c) => c.label.toLowerCase().endsWith(`> ${n}`) || c.label.toLowerCase() === n); };
      const rows = parseCsv(await readFile(file));
      const errors: string[] = []; const groups = new Map<string, { row: number; r: Record<string, string> }[]>();
      rows.forEach((r, i) => { if (!r.name) errors.push(`Row ${i + 2}: missing name`); else groups.set(r.name.trim(), [...(groups.get(r.name.trim()) ?? []), { row: i + 2, r }]); });
      const products = [...groups.entries()].map(([name, lines]) => {
        const first = lines[0]!.r; const cat = findCat(first.category ?? "");
        if (!cat) errors.push(`“${name}”: category “${first.category}” not found (use a name from your category list)`);
        if ((first.description ?? "").length < 10) errors.push(`“${name}”: description must be at least 10 characters`);
        if (first.hsn_code && !/^(\d{4}|\d{6}|\d{8})$/.test(first.hsn_code)) errors.push(`“${name}”: HSN code must be 4, 6 or 8 digits`);
        if (lines.length > 100) errors.push(`“${name}” has more than 100 variants`);
        const variants = lines.map(({ row, r }) => {
          const price = rupeesToPaise(r.price); const mrp = rupeesToPaise(r.mrp); const stock = wholeNumber(r.stock, 0, 1_000_000, `Row ${row} stock`) ?? 0;
          const weight = wholeNumber(r.weight_grams, 1, 100_000, `Row ${row} weight in grams`);
          if (mrp === null) errors.push(`Row ${row}: invalid MRP`);
          if (price === undefined || price === null) errors.push(`Row ${row}: price is required`);
          if (mrp !== undefined && mrp !== null && price && mrp < price) errors.push(`Row ${row}: MRP is below the price`);
          return { sku: r.sku, title: r.variant || "Standard", price: price ?? 0, ...(mrp ? { compareAtPrice: mrp } : {}), stock, ...(weight ? { weightGrams: weight } : {}) };
        });
        return {
          name, categoryId: cat?.id, description: first.description, ...(first.short_description ? { shortDescription: first.short_description } : {}),
          ...(first.brand ? { brand: first.brand } : {}), ...(first.hsn_code ? { hsnCode: first.hsn_code } : {}), taxRate: gstRate(first.gst_percent, lines[0].row),
          tags: (first.tags ?? "").split(/[;|]/).map((t) => t.trim()).filter(Boolean).slice(0, 20), variants,
        };
      });
      if (products.length > 100) errors.push("Import at most 100 products per file");
      if (errors.length) { setImportErrors(errors.slice(0, 50)); message.error("Fix the problems listed and upload again"); return; }
      const res = await bulkApi.create(products);
      setImportResult(res);
      if (res.created) { message.success(`${res.created} product${res.created === 1 ? "" : "s"} imported as drafts`); client.invalidateQueries({ queryKey: ["products"] }); }
    } catch (e) { message.error(getAuthError(e)); } finally { setBusy(null); }
  };

  return <div className="modern-page">
    <Modal open={Boolean(review)} title={review ? `Apply ${review.changes.length} change${review.changes.length === 1 ? "" : "s"}?` : ""} width={760} okText="Apply changes" confirmLoading={applying} onOk={() => void applyReview()} onCancel={() => setReview(null)}>
      {review && <Space orientation="vertical" style={{ width: "100%" }}>
        <small className="modal-copy">{review.unchanged ? `${review.unchanged} row${review.unchanged === 1 ? "" : "s"} already match and are skipped. ` : ""}Prices of items live in a flash sale can&apos;t change until they leave the sale.</small>
        {review.notFound.length > 0 && <Alert type="warning" showIcon message={`${review.notFound.length} SKU${review.notFound.length === 1 ? "" : "s"} not in your store (skipped)`} description={review.notFound.slice(0, 20).join(", ")} />}
        <Table size="small" rowKey="sku" dataSource={review.changes} pagination={{ pageSize: 10, hideOnSinglePage: true }} scroll={{ x: 640 }} columns={[
          { title: "SKU", render: (_: unknown, c: Change) => <span><strong className="mono">{c.sku}</strong><br /><small className="modal-copy">{c.product}</small></span> },
          { title: "Price", render: (_: unknown, c: Change) => arrow(c.price, money) },
          { title: "MRP", render: (_: unknown, c: Change) => arrow(c.mrp, money) },
          { title: "Stock", render: (_: unknown, c: Change) => arrow(c.stock, String) },
        ]} />
      </Space>}
    </Modal>
    <PageHero kicker="Seller Hub" title="Bulk tools" description="Work in Excel or Google Sheets: export, edit, and upload as CSV." />
    <div className="dashboard-grid">
      <article className="panel">
        <div className="panel-heading"><div><span>Inventory</span><h3>Update prices & stock</h3></div></div>
        <ol className="modal-copy" style={{ paddingLeft: 18 }}><li>Download your current SKUs.</li><li>Change price, MRP (₹) or stock. Leave a cell empty to keep it. Enter 0 to clear MRP.</li><li>Upload up to 2,000 changes and review them before saving.</li></ol>
        <Space wrap>
          <Button icon={<FiDownload />} loading={busy === "export"} onClick={exportCurrent}>Download my SKUs</Button>
          <Upload accept=".csv,text/csv" showUploadList={false} beforeUpload={(f) => { void uploadStock(f); return false; }}><Button type="primary" icon={<FiUpload />} loading={busy === "stock"}>Upload CSV</Button></Upload>
        </Space>
        {stockResult && <Space orientation="vertical" style={{ width: "100%", marginTop: 14 }}>
          {stockResult.updated > 0 && <Alert type="success" showIcon message={`${stockResult.updated} SKUs updated`} />}
          {stockResult.notFound.length > 0 && <Alert type="warning" showIcon message="SKUs not found in your store" description={stockResult.notFound.join(", ")} />}
          {stockResult.errors.length > 0 && <Alert type="error" showIcon message="Nothing was saved" description={<ul style={{ margin: 0, paddingLeft: 18 }}>{stockResult.errors.map((e, i) => <li key={i}>{e.sku ? `${e.sku}: ` : ""}{e.error}</li>)}</ul>} />}
        </Space>}
      </article>
      <article className="panel">
        <div className="panel-heading"><div><span>Catalog</span><h3>Import new products</h3></div></div>
        <ol className="modal-copy" style={{ paddingLeft: 18 }}>
          <li>Download the template. One row per option (size/colour); rows with the same name become one product.</li>
          <li>Use category names exactly as listed below. Separate tags with “;”. Prices in ₹.</li>
          <li>Upload. Products are created as <strong>drafts</strong>: add photos, then submit them for review.</li>
        </ol>
        <Space wrap>
          <Button icon={<FiDownload />} onClick={() => downloadText("product-import-template.csv", toCsv([PRODUCT_COLUMNS, ["Mango Pickle", "Pickles", "Sita", "2001", "12", "Spicy raw mango in mustard oil", "Small-batch raw mango pickle made with cold-pressed mustard oil. No preservatives.", "pickle;mango;homemade", "250 g", "MP-250", "149", "179", "40", "350"], ["Mango Pickle", "Pickles", "Sita", "2001", "12", "", "", "", "500 g", "MP-500", "279", "329", "25", "650"]]))}>Download template</Button>
          <Upload accept=".csv,text/csv" showUploadList={false} beforeUpload={(f) => { void uploadProducts(f); return false; }}><Button type="primary" icon={<FiUpload />} loading={busy === "import"} disabled={!categories.data}>Upload CSV</Button></Upload>
        </Space>
        <details style={{ marginTop: 12 }}><summary className="modal-copy">Category names</summary><p className="modal-copy">{flatten(categories.data ?? []).map((c) => c.label).join(" · ") || "Loading…"}</p></details>
        {importErrors.length > 0 && <Alert style={{ marginTop: 12 }} type="error" showIcon message="Nothing was imported" description={<ul style={{ margin: 0, paddingLeft: 18 }}>{importErrors.map((e) => <li key={e}>{e}</li>)}</ul>} />}
        {importResult && <Table style={{ marginTop: 12 }} size="small" rowKey="index" pagination={false} dataSource={importResult.results} columns={[
          { title: "Product", dataIndex: "name" }, { title: "Result", render: (_: unknown, r) => r.id ? <Tag color="green">Draft created</Tag> : <Tag color="red">{r.error}</Tag> },
        ]} />}
      </article>
    </div>
  </div>;
}

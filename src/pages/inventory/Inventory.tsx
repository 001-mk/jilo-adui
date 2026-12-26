import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Avatar, Button, Drawer, Empty, Input, InputNumber, Modal, Segmented, Select, Space, Table, Tabs, Tag, message } from "../../ui";
import { FiAlertTriangle, FiBox, FiClock, FiDownload, FiPackage, FiSearch, FiSliders, FiXCircle } from "react-icons/fi";
import { dateLabel, money } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { inventoryApi, MOVEMENT_LABELS, priceHistoryApi, reportsApi, type PricePoint, type AdjustReason, type InventoryRow, type StockMovement } from "../../api/operations";
import { PageHero, QueryView } from "../../components/ui";
import { useCan, useIsVendor } from "../../components/roles";

type StockFilter = "all" | "low" | "out" | "healthy";
const REASONS: { value: AdjustReason; label: string; sign: 1 | -1 | 0 }[] = [
  { value: "received", label: "Goods received", sign: 1 }, { value: "count", label: "Stock count correction", sign: 0 },
  { value: "damaged", label: "Damaged", sign: -1 }, { value: "expired", label: "Expired", sign: -1 }, { value: "lost", label: "Lost / missing", sign: -1 }, { value: "other", label: "Other", sign: 0 },
];

/** Stock across the marketplace (or one store): levels, value, a full movement history and manual adjustments. */
export default function Inventory() {
  const vendor = useIsVendor(); const canAdjust = useCan(vendor ? "store.products" : "inventory.manage"); const canExport = useCan(vendor ? "store.analytics" : "reports.export");
  const api = inventoryApi(vendor); const client = useQueryClient();
  const [stock, setStock] = useState<StockFilter>("all"); const [search, setSearch] = useState(""); const [page, setPage] = useState(1);
  const [history, setHistory] = useState<InventoryRow | null>(null); const [adjusting, setAdjusting] = useState<InventoryRow | null>(null);
  const params = { page, limit: 20, stock, search: search.trim() || undefined };
  const list = useQuery({ queryKey: ["inventory", vendor, params], queryFn: () => api.list(params), placeholderData: (old) => old });
  const summary = useQuery({ queryKey: ["inventory-summary", vendor], queryFn: api.summary });
  const s = summary.data;
  const refresh = () => ["inventory", "inventory-summary", "stock-movements"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));

  return <div className="modern-page">
    <PageHero kicker={vendor ? "Seller Hub" : "Marketplace"} title="Inventory" description={vendor ? "Your stock levels, what's selling and every stock change (sales, cancellations, returns, edits)." : "Stock across every seller: what is running out, stock value and a full movement history."}>
      {canExport && <Button icon={<FiDownload />} href={reportsApi.url(vendor, "inventory", {})}>Stock report (CSV)</Button>}
    </PageHero>
    <section className="catalog-summary-grid">
      <article><span><FiBox /></span><div><small>Live variants</small><strong>{s?.variants ?? 0}</strong><em>{(s?.units ?? 0).toLocaleString("en-IN")} units in stock</em></div></article>
      <article className={s?.outOfStock ? "attention" : ""}><span><FiXCircle /></span><div><small>Out of stock</small><strong>{s?.outOfStock ?? 0}</strong><em>Customers can&apos;t buy these</em></div></article>
      <article className={s?.lowStock ? "attention" : ""}><span><FiAlertTriangle /></span><div><small>Running low</small><strong>{s?.lowStock ?? 0}</strong><em>{s?.lowStockAt ?? 5} or fewer left</em></div></article>
      <article><span><FiPackage /></span><div><small>Stock value</small><strong>{money(s?.stockValue)}</strong><em>At seller prices</em></div></article>
    </section>
    <article className="panel directory-panel">
      <div className="table-toolbar wrap">
        <Input prefix={<FiSearch />} allowClear placeholder="Product or SKU…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} style={{ maxWidth: 280 }} />
        <Segmented value={stock} onChange={(v) => { setStock(v as StockFilter); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "out", label: "Out of stock" }, { value: "low", label: "Low" }, { value: "healthy", label: "Healthy" }]} />
      </div>
      <QueryView query={list} label="inventory">
        <Table rowKey="variantId" dataSource={list.data?.items ?? []} loading={list.isFetching} scroll={{ x: 900 }} locale={{ emptyText: <Empty description="No stock matches" /> }}
          pagination={{ current: page, pageSize: 20, total: list.data?.total, showSizeChanger: false, onChange: setPage }}
          columns={[
            { title: "Product", render: (_: unknown, r: InventoryRow) => <div className="person-cell"><Avatar shape="square" size={40} src={r.imageUrl} icon={<FiBox />} /><span><strong>{r.productName}</strong><small>{r.variant} · {r.sku}{r.deliveryType === "local" ? " · local delivery" : ""}</small></span></div> },
            ...(!vendor ? [{ title: "Seller", dataIndex: "storeName" }] : []),
            { title: "In stock", align: "right" as const, render: (_: unknown, r: InventoryRow) => <Tag color={!r.isActive ? "default" : r.stock === 0 ? "red" : r.stock <= (s?.lowStockAt ?? 5) ? "orange" : "green"}>{r.stock}</Tag> },
            { title: "Sold (30 days)", dataIndex: "sold30d", align: "right" as const },
            { title: "Days left", align: "right" as const, render: (_: unknown, r: InventoryRow) => { if (!r.sold30d) return <small className="modal-copy">No recent sales</small>; const d = Math.floor(r.stock / (r.sold30d / 30)); return d < 7 && r.stock > 0 ? <Tag color="orange">≈ {d} days · reorder</Tag> : <span>≈ {d}</span>; } },
            { title: "Value", align: "right" as const, render: (_: unknown, r: InventoryRow) => money(r.stockValue) },
            { title: "Last change", render: (_: unknown, r: InventoryRow) => dateLabel(r.lastMovement) },
            { title: "", render: (_: unknown, r: InventoryRow) => <Space><Button size="small" icon={<FiClock />} onClick={() => setHistory(r)}>History</Button>{canAdjust && <Button size="small" icon={<FiSliders />} onClick={() => setAdjusting(r)}>Adjust</Button>}</Space> },
          ]} />
      </QueryView>
    </article>
    <MovementsDrawer row={history} vendor={vendor} onClose={() => setHistory(null)} />
    <AdjustModal row={adjusting} vendor={vendor} onClose={() => setAdjusting(null)} onDone={refresh} />
  </div>;
}

function MovementsDrawer({ row, vendor, onClose }: { row: InventoryRow | null; vendor: boolean; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["stock-movements", vendor, row?.variantId, page], queryFn: () => inventoryApi(vendor).movements({ variantId: row!.variantId, page, limit: 20 }), enabled: Boolean(row) });
  const prices = useQuery({ queryKey: ["price-history", vendor, row?.variantId], queryFn: () => priceHistoryApi(vendor, row!.variantId), enabled: Boolean(row) });
  return <Drawer size={640} open={Boolean(row)} onClose={onClose} title={row ? `${row.productName} · ${row.variant}` : ""} extra={row && <Tag>{row.stock} in stock</Tag>}>
    <Tabs items={[{ key: "stock", label: "Stock movements", children: <>
    <QueryView query={q} label="stock history">
      <Table size="small" rowKey="id" dataSource={q.data?.items ?? []} pagination={{ current: page, pageSize: 20, total: q.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
        { title: "When", render: (_: unknown, m: StockMovement) => dateLabel(m.createdAt, true) },
        { title: "What", render: (_: unknown, m: StockMovement) => <span>{MOVEMENT_LABELS[m.reason] ?? m.reason}{m.ref && <><br /><small className="modal-copy">{m.ref}</small></>}</span> },
        { title: "Change", align: "right" as const, render: (_: unknown, m: StockMovement) => <strong style={{ color: m.change < 0 ? "var(--ui-danger-text)" : "var(--ui-success-text)" }}>{m.change > 0 ? `+${m.change}` : m.change}</strong> },
        { title: "Balance", dataIndex: "balance", align: "right" as const },
        { title: "By", render: (_: unknown, m: StockMovement) => m.actor || "—" },
      ]} />
    </QueryView>
    </> }, { key: "prices", label: "Price history", children: <QueryView query={prices} label="price history">
      <Table size="small" rowKey="id" dataSource={prices.data ?? []} pagination={{ pageSize: 20, hideOnSinglePage: true }} locale={{ emptyText: <Empty description="No price changes" /> }} columns={[
        { title: "When", render: (_: unknown, p: PricePoint) => dateLabel(p.createdAt, true) },
        { title: "Customer price", align: "right" as const, render: (_: unknown, p: PricePoint) => money(p.price) },
        { title: "Seller price", align: "right" as const, render: (_: unknown, p: PricePoint) => money(p.vendorPrice) },
        { title: "MRP", align: "right" as const, render: (_: unknown, p: PricePoint) => (p.compareAtPrice ? money(p.compareAtPrice) : "—") },
        { title: "By", render: (_: unknown, p: PricePoint) => p.actor || "System / rule" },
      ]} />
    </QueryView> }]} />
  </Drawer>;
}

function AdjustModal({ row, vendor, onClose, onDone }: { row: InventoryRow | null; vendor: boolean; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState<AdjustReason>("received"); const [qty, setQty] = useState<number | null>(null); const [direction, setDirection] = useState<1 | -1>(1); const [note, setNote] = useState("");
  const meta = REASONS.find((r) => r.value === reason)!;
  const sign = meta.sign || direction;
  // A stock count is entered as the number counted; the change is worked out from the current stock.
  const counting = reason === "count";
  const change = counting ? (qty ?? 0) - (row?.stock ?? 0) : (qty ?? 0) * sign;
  const save = useMutation({
    mutationFn: () => inventoryApi(vendor).adjust(row!.variantId, { change, reason, note: note.trim() || undefined }),
    onSuccess: (r) => { message.success(`Stock is now ${r.stock}`); onDone(); onClose(); setQty(null); setNote(""); },
    onError: (e) => message.error(getAuthError(e)),
  });
  return <Modal open={Boolean(row)} title={row ? `Adjust stock: ${row.productName} (${row.variant})` : ""} onCancel={onClose} onOk={() => save.mutate()} okText="Save" okButtonProps={{ disabled: (counting ? qty === null || change === 0 : !qty) || (row ? row.stock + change < 0 : true) }} confirmLoading={save.isPending}>
    {row && <Space orientation="vertical" style={{ width: "100%" }}>
      <p className="modal-copy">Now {row.stock} in stock. Every change is logged with your name. To set exact numbers for many items, use Bulk tools.</p>
      <Select style={{ width: "100%" }} value={reason} onChange={(v) => { setReason(v); setQty(null); }} options={REASONS.map((r) => ({ value: r.value, label: r.label }))} />
      {counting ? <Space wrap>
        <InputNumber min={0} max={1000000} precision={0} value={qty} onChange={(v) => setQty(typeof v === "number" ? v : null)} placeholder="Units counted" addonBefore="Counted" />
        {qty !== null && <span>{change === 0 ? "Matches the system: nothing to change" : <>Change: <strong>{change > 0 ? `+${change}` : change}</strong></>}</span>}
      </Space> : <Space wrap>
        {!meta.sign && <Segmented value={direction} onChange={(v) => setDirection(v as 1 | -1)} options={[{ value: 1, label: "Add" }, { value: -1, label: "Remove" }]} />}
        <InputNumber min={1} max={100000} precision={0} value={qty} onChange={(v) => setQty(typeof v === "number" ? v : null)} placeholder="Units" addonBefore={sign > 0 ? "+" : "−"} />
        {qty ? <span>New stock: <strong>{row.stock + change}</strong>{row.stock + change < 0 && <span className="text-danger"> (can&apos;t go below 0)</span>}</span> : null}
      </Space>}
      <Input maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (invoice number, batch, reason…)" />
    </Space>}
  </Modal>;
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Drawer, Empty, Form, Input, InputNumber, Modal, Progress, Select, Space, Table, Tag, message } from "../../ui";
import dayjs, { type Dayjs } from "dayjs";
import { useDeferredValue, useState } from "react";
import { FiPlus, FiZap } from "react-icons/fi";
import { dateLabel, money, vendorApi } from "../../api/admin";
import { apiGet, apiPatch, apiPost, getAuthError } from "../../api/auth";
import { toPaise, useCan, useIsVendor } from "../../components/roles";
import { PageHero, QueryView } from "../../components/ui";

type Phase = "upcoming" | "live" | "ended" | "cancelled";
interface Sale { id: string; title: string; slug: string; description?: string | null; startsAt: string; endsAt: string; minDiscountPercent: number; cancelledAt: string | null; phase: Phase; items?: number; sellers?: number; sold?: number }
interface Entry { id: string; saleId: string; variantId: string; productName: string; variantTitle: string; sku: string; storeName: string; saleVendorPrice: number; originalVendorPrice: number | null; currentVendorPrice: number; customerPrice: number; quantityLimit: number | null; soldCount: number; stock: number; state: "joined" | "live" | "ended" | "removed"; endReason: string | null; saleTitle?: string; saleStartsAt?: string; saleEndsAt?: string }

const PHASE: Record<Phase, [string, string]> = { upcoming: ["Upcoming", "blue"], live: ["Live", "green"], ended: ["Ended", "default"], cancelled: ["Cancelled", "red"] };
const STATE: Record<Entry["state"], [string, string]> = { joined: ["Waiting to start", "blue"], live: ["Live", "green"], ended: ["Ended", "default"], removed: ["Removed", "red"] };
const END: Record<string, string> = { sold_out: "sale quantity sold", ended: "sale ended", cancelled: "sale cancelled", removed: "removed by the marketplace", seller_left: "you left", price_not_lower: "your price was already lower", not_live: "listing not live", not_started: "sale closed before it started" };

const api = {
  list: () => apiGet<Sale[]>("/admin/flash-sales"),
  get: (id: string) => apiGet<Sale & { items: Entry[] }>(`/admin/flash-sales/${id}`),
  create: (d: Record<string, unknown>) => apiPost<Sale>("/admin/flash-sales", d),
  update: (id: string, d: Record<string, unknown>) => apiPatch<Sale>(`/admin/flash-sales/${id}`, d),
  cancel: (id: string) => apiPost<Sale>(`/admin/flash-sales/${id}/cancel`),
  removeItem: (id: string) => apiPost<{ ok: true }>(`/admin/flash-sale-items/${id}/remove`),
  vendor: () => apiGet<{ sales: Sale[]; entries: Entry[] }>("/vendor/flash-sales"),
  join: (saleId: string, d: { variantId: string; salePrice: number; quantityLimit?: number }) => apiPost<{ id: string }>(`/vendor/flash-sales/${saleId}/join`, d),
  leave: (itemId: string) => apiPost<{ ok: true }>(`/vendor/flash-sale-items/${itemId}/leave`),
};

/** "starts in 2 d 4 h" / "ends in 3 h" for a sale shown to sellers. */
const countdown = (s: Pick<Sale, "startsAt" | "endsAt">) => {
  const now = Date.now(); const start = new Date(s.startsAt).getTime(); const end = new Date(s.endsAt).getTime();
  const fmt = (ms: number) => { const h = Math.floor(ms / 3600_000); return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : h >= 1 ? `${h} h` : `${Math.max(1, Math.ceil(ms / 60_000))} min`; };
  return now < start ? `starts in ${fmt(start - now)}` : now < end ? `ends in ${fmt(end - now)}` : "ended";
};
const windowLabel = (s: Pick<Sale, "startsAt" | "endsAt">) => `${dateLabel(s.startsAt, true)} → ${dateLabel(s.endsAt, true)}`;
const slugify = (t: string) => t.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

function Progressbar({ e }: { e: Pick<Entry, "soldCount" | "quantityLimit"> }) {
  return e.quantityLimit ? <Progress size="small" percent={Math.round((e.soldCount / e.quantityLimit) * 100)} format={() => `${e.soldCount}/${e.quantityLimit}`} /> : <span>{e.soldCount} sold</span>;
}

// ---------------- staff ----------------

function StaffView() {
  const canEdit = useCan("coupons.manage");
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["flash-sales"], queryFn: api.list });
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form] = Form.useForm();
  const refresh = () => { qc.invalidateQueries({ queryKey: ["flash-sales"] }); qc.invalidateQueries({ queryKey: ["flash-sale"] }); };
  const create = useMutation({ mutationFn: api.create, onSuccess: () => { message.success("Sale created: sellers can join now"); setCreating(false); form.resetFields(); refresh(); }, onError: (e) => message.error(getAuthError(e)) });
  return <div className="modern-page">
    <PageHero kicker="Marketing" title="Flash sales" description="Time-boxed sales sellers join with a lower price. Prices switch automatically at the start and back at the end, or when a seller's sale quantity sells out.">
      {canEdit && <Button type="primary" icon={<FiPlus />} onClick={() => setCreating(true)}>New flash sale</Button>}
    </PageHero>
    <QueryView query={q} label="flash sales">
      <article className="panel directory-panel">
        <Table<Sale> rowKey="id" dataSource={q.data} pagination={{ pageSize: 20, hideOnSinglePage: true }} locale={{ emptyText: <Empty description="No flash sales yet" /> }}
          onRow={(s) => ({ onClick: () => setOpen(s.id), style: { cursor: "pointer" } })} columns={[
            { title: "Sale", render: (_, s) => <><strong>{s.title}</strong><div><small className="modal-copy">/{s.slug} · at least {s.minDiscountPercent}% off</small></div></> },
            { title: "When", render: (_, s) => windowLabel(s) },
            { title: "Status", render: (_, s) => <Tag color={PHASE[s.phase][1]}>{PHASE[s.phase][0]}</Tag> },
            { title: "Sellers", align: "right", dataIndex: "sellers" },
            { title: "Items", align: "right", dataIndex: "items" },
            { title: "Units sold", align: "right", dataIndex: "sold" },
          ]} />
      </article>
    </QueryView>
    <SaleDrawer id={open} onClose={() => setOpen(null)} canEdit={canEdit} onChange={refresh} />
    <Modal open={creating} title="New flash sale" okText="Create sale" confirmLoading={create.isPending} onCancel={() => setCreating(false)} onOk={() => form.submit()} destroyOnHidden>
      <Form form={form} layout="vertical" initialValues={{ minDiscountPercent: 10, window: [dayjs().add(1, "day").startOf("hour"), dayjs().add(1, "day").startOf("hour").add(6, "hour")] }}
        onValuesChange={(c: { title?: string }) => { if (c.title !== undefined && !form.isFieldTouched("slug")) form.setFieldValue("slug", slugify(c.title)); }}
        onFinish={(v: { title: string; slug: string; description?: string; minDiscountPercent: number; window: [Dayjs, Dayjs] }) => create.mutate({ title: v.title, slug: v.slug, description: v.description || undefined, minDiscountPercent: v.minDiscountPercent, startsAt: v.window[0].toISOString(), endsAt: v.window[1].toISOString() })}>
        <Form.Item name="title" label="Title" rules={[{ required: true, min: 3, max: 120 }]}><Input placeholder="e.g. Diwali Lightning Deals" /></Form.Item>
        <Form.Item name="slug" label="Address" rules={[{ required: true, pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, message: "Lowercase letters, numbers and dashes" }]}><Input addonBefore="/flash-sale/" /></Form.Item>
        <Form.Item name="window" label="Runs" rules={[{ required: true }]} extra="At most 14 days. Prices change within a minute of the start and end."><DatePicker.RangePicker showTime={{ format: "HH:mm" }} format="D MMM YYYY HH:mm" style={{ width: "100%" }} disabledDate={(d) => d.isBefore(dayjs(), "day")} /></Form.Item>
        <Form.Item name="minDiscountPercent" label="Minimum discount (%)" extra="Sellers must cut their price by at least this much to join." rules={[{ required: true }]}><InputNumber min={0} max={90} precision={2} style={{ width: 160 }} /></Form.Item>
        <Form.Item name="description" label="Description (shown to shoppers)"><Input.TextArea rows={2} maxLength={500} /></Form.Item>
      </Form>
    </Modal>
  </div>;
}

function SaleDrawer({ id, onClose, canEdit, onChange }: { id: string | null; onClose: () => void; canEdit: boolean; onChange: () => void }) {
  const q = useQuery({ queryKey: ["flash-sale", id], queryFn: () => api.get(id!), enabled: Boolean(id) });
  const s = q.data;
  const cancel = useMutation({ mutationFn: () => api.cancel(id!), onSuccess: () => { message.success("Sale cancelled; prices are back to normal"); onChange(); q.refetch(); }, onError: (e) => message.error(getAuthError(e)) });
  const remove = useMutation({ mutationFn: api.removeItem, onSuccess: () => { message.success("Entry removed"); onChange(); q.refetch(); }, onError: (e) => message.error(getAuthError(e)) });
  const endNow = useMutation({ mutationFn: () => api.update(id!, { endsAt: new Date().toISOString() }), onSuccess: () => { message.success("Sale ended"); onChange(); q.refetch(); }, onError: (e) => message.error(getAuthError(e)) });
  return <Drawer size={860} open={Boolean(id)} onClose={onClose} destroyOnHidden title={s?.title ?? "Flash sale"} extra={s && <Tag color={PHASE[s.phase][1]}>{PHASE[s.phase][0]}</Tag>}>
    <QueryView query={q} label="sale">
      {s && <Space orientation="vertical" style={{ width: "100%" }} size={16}>
        <p className="modal-copy">{windowLabel(s)} · at least {s.minDiscountPercent}% off{s.description ? ` · ${s.description}` : ""}</p>
        {canEdit && (s.phase === "upcoming" || s.phase === "live") && <Space>
          {s.phase === "live" && <Button onClick={() => Modal.confirm({ title: "End this sale now?", content: "Every price goes back to normal within a minute.", okText: "End now", onOk: () => endNow.mutateAsync() })}>End now</Button>}
          <Button danger onClick={() => Modal.confirm({ title: "Cancel this sale?", content: "Live prices go back to normal right away and sellers' entries close.", okText: "Cancel sale", okButtonProps: { danger: true }, onOk: () => cancel.mutateAsync() })}>Cancel sale</Button>
        </Space>}
        <Table<Entry> size="small" rowKey="id" dataSource={s.items} pagination={{ pageSize: 25, hideOnSinglePage: true }} scroll={{ x: 760 }} locale={{ emptyText: <Empty description="No seller has joined yet" /> }} columns={[
          { title: "Item", render: (_, e) => <><strong>{e.productName}</strong><div><small>{e.variantTitle} · {e.sku}</small></div></> },
          { title: "Seller", dataIndex: "storeName" },
          { title: "Price", render: (_, e) => <><div>{money(e.saleVendorPrice)}</div><small className="modal-copy">normally {money(e.originalVendorPrice ?? e.currentVendorPrice)}</small></> },
          { title: "Sold", render: (_, e) => <Progressbar e={e} /> },
          { title: "State", render: (_, e) => <><Tag color={STATE[e.state][1]}>{STATE[e.state][0]}</Tag>{e.endReason && <div><small>{END[e.endReason] ?? e.endReason}</small></div>}</> },
          ...(canEdit ? [{ title: "", render: (_: unknown, e: Entry) => (e.state === "joined" || e.state === "live") && <Button size="small" danger loading={remove.isPending && remove.variables === e.id} onClick={() => remove.mutate(e.id)}>Remove</Button> }] : []),
        ]} />
      </Space>}
    </QueryView>
  </Drawer>;
}

// ---------------- sellers ----------------

function SellerView() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["vendor-flash-sales"], queryFn: api.vendor });
  const [joining, setJoining] = useState<Sale | null>(null);
  const leave = useMutation({ mutationFn: api.leave, onSuccess: () => { message.success("Left the sale; your normal price is back"); qc.invalidateQueries({ queryKey: ["vendor-flash-sales"] }); }, onError: (e) => message.error(getAuthError(e)) });
  return <div className="modern-page">
    <PageHero kicker="My store" title="Flash sales" description="Join marketplace sales with a lower price on your items. Your price switches automatically when the sale starts and returns when it ends, or when your sale quantity sells out." />
    <QueryView query={q} label="flash sales">
      {q.data && <>
        <article className="panel" style={{ padding: 20, marginBottom: 16 }}>
          <h3><FiZap /> Sales you can join</h3>
          {q.data.sales.length ? <Table<Sale> size="small" rowKey="id" pagination={false} dataSource={q.data.sales} columns={[
            { title: "Sale", render: (_, s) => <><strong>{s.title}</strong> <Tag color={PHASE[s.phase][1]}>{PHASE[s.phase][0]}</Tag>{s.description && <div><small className="modal-copy">{s.description}</small></div>}</> },
            { title: "When", render: (_, s) => <><div>{windowLabel(s)}</div><small className="modal-copy">{countdown(s)}</small></> },
            { title: "Needs", render: (_, s) => `${s.minDiscountPercent}% off or more` },
            { title: "Your items", render: (_, s) => { const n = q.data!.entries.filter((e) => e.saleId === s.id && (e.state === "joined" || e.state === "live")).length; return n ? <Tag color="green">{n} added</Tag> : <small className="modal-copy">none yet</small>; } },
            { title: "", render: (_, s) => <Button type="primary" size="small" onClick={() => setJoining(s)}>Add items</Button> },
          ]} /> : <Empty description="No sales open right now. You'll see new ones here." />}
        </article>
        <article className="panel directory-panel">
          <h3 style={{ padding: "16px 16px 0" }}>Your entries</h3>
          <Alert style={{ margin: "8px 16px" }} type="info" showIcon message="While an item is live in a sale, its price and MRP are locked. Leave the sale to change them." />
          <Table<Entry> size="small" rowKey="id" dataSource={q.data.entries} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 700 }} locale={{ emptyText: <Empty description="You haven't joined a sale yet" /> }} columns={[
            { title: "Item", render: (_, e) => <><strong>{e.productName}</strong><div><small>{e.variantTitle} · {e.sku}</small></div></> },
            { title: "Sale", render: (_, e) => <>{e.saleTitle ?? "—"}{e.saleStartsAt && e.saleEndsAt && <div><small className="modal-copy">{countdown({ startsAt: e.saleStartsAt, endsAt: e.saleEndsAt })}</small></div>}</> },
            { title: "Sale price", render: (_, e) => { const before = e.originalVendorPrice ?? e.currentVendorPrice; const pct = before ? Math.round((1 - e.saleVendorPrice / before) * 100) : 0; return <><div>{money(e.saleVendorPrice)} {pct > 0 && <Tag color="volcano">−{pct}%</Tag>}</div><small className="modal-copy">normally {money(before)}</small></>; } },
            { title: "Sold", render: (_, e) => <Progressbar e={e} /> },
            { title: "State", render: (_, e) => <><Tag color={STATE[e.state][1]}>{STATE[e.state][0]}</Tag>{e.endReason && <div><small>{END[e.endReason] ?? e.endReason}</small></div>}</> },
            { title: "", render: (_, e) => (e.state === "joined" || e.state === "live") && <Button size="small" loading={leave.isPending && leave.variables === e.id} onClick={() => Modal.confirm({ title: "Leave the sale for this item?", content: e.state === "live" ? "Your normal price comes back right away." : undefined, okText: "Leave", onOk: () => leave.mutateAsync(e.id) })}>Leave</Button> },
          ]} />
        </article>
      </>}
    </QueryView>
    <JoinModal sale={joining} taken={new Set((q.data?.entries ?? []).filter((e) => e.saleId === joining?.id && (e.state === "joined" || e.state === "live")).map((e) => e.variantId))} onClose={() => setJoining(null)} onDone={() => qc.invalidateQueries({ queryKey: ["vendor-flash-sales"] })} />
  </div>;
}

function JoinModal({ sale, taken, onClose, onDone }: { sale: Sale | null; taken: Set<string>; onClose: () => void; onDone: () => void }) {
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search);
  const products = useQuery({ queryKey: ["vendor-products-for-sale", term], queryFn: () => vendorApi.products.list({ search: term || undefined, status: "active", limit: 20 }), enabled: Boolean(sale) });
  const [form] = Form.useForm();
  const variantId = Form.useWatch("variantId", form) as string | undefined;
  // Items already in this sale can't be added twice.
  const options = (products.data?.items ?? []).flatMap((p) => p.variants.filter((v) => v.id && v.isActive !== false).map((v) => ({ value: v.id!, label: `${p.name} · ${v.title} (${v.sku}) · ${v.stock} in stock${taken.has(v.id!) ? " · already added" : ""}`, disabled: taken.has(v.id!) || v.stock < 1, vendorPrice: v.vendorPrice ?? v.price, stock: v.stock })));
  const chosen = options.find((o) => o.value === variantId);
  const max = chosen && sale ? Math.floor(chosen.vendorPrice * (100 - sale.minDiscountPercent) / 100) : undefined;
  const salePrice = Form.useWatch("salePrice", form) as number | undefined; const qty = Form.useWatch("quantityLimit", form) as number | undefined;
  const off = chosen && salePrice ? Math.round((1 - (salePrice * 100) / chosen.vendorPrice) * 100) : null;
  const join = useMutation({ mutationFn: (d: { variantId: string; salePrice: number; quantityLimit?: number }) => api.join(sale!.id, d), onSuccess: () => { message.success("Added to the sale"); form.resetFields(["variantId", "salePrice", "quantityLimit"]); onDone(); }, onError: (e) => message.error(getAuthError(e)) });
  return <Modal open={Boolean(sale)} title={`Add items to ${sale?.title ?? "the sale"}`} okText="Add to sale" confirmLoading={join.isPending} onCancel={onClose} onOk={() => form.submit()} destroyOnHidden>
    <p className="modal-copy">Enter your sale price the same way you enter prices on your listings. The customer price follows your commission rule as usual. Add more items one at a time.</p>
    <Form form={form} layout="vertical" onFinish={(v: { variantId: string; salePrice: number; quantityLimit?: number }) => join.mutate({ variantId: v.variantId, salePrice: toPaise(v.salePrice) ?? 0, quantityLimit: v.quantityLimit || undefined })}>
      <Form.Item name="variantId" label="Item" rules={[{ required: true, message: "Choose an item" }]}>
        <Select showSearch filterOption={false} onSearch={setSearch} loading={products.isFetching} options={options} placeholder="Search your live products" notFoundContent={products.isFetching ? "Searching…" : "No live products found"} />
      </Form.Item>
      {chosen && <Alert style={{ marginBottom: 12 }} type="info" showIcon message={`Your price now: ${money(chosen.vendorPrice)}. For this sale: ${money(max ?? 0)} or less.`}
        description={<Space wrap>{[sale!.minDiscountPercent, sale!.minDiscountPercent + 5, sale!.minDiscountPercent + 10].filter((p) => p < 90).map((p) => <Button key={p} size="small" onClick={() => form.setFieldValue("salePrice", Math.floor(chosen.vendorPrice * (100 - p) / 100) / 100)}>{p}% off · {money(Math.floor(chosen.vendorPrice * (100 - p) / 100))}</Button>)}</Space>} />}
      <Space style={{ width: "100%" }} styles={{ item: { flex: 1 } }}>
        <Form.Item name="salePrice" label="Sale price (₹)" rules={[{ required: true }, { validator: (_, v?: number) => (!v || !max || toPaise(v)! <= max ? Promise.resolve() : Promise.reject(new Error(`At most ${money(max)}`))) }]}><InputNumber min={1} precision={2} style={{ width: "100%" }} /></Form.Item>
        <Form.Item name="quantityLimit" label="Units at this price" extra={chosen && qty && qty > chosen.stock ? `You have ${chosen.stock} in stock, so at most ${chosen.stock} can sell.` : off !== null && off > 0 ? `${off}% off your current price` : "Empty: all your stock"}><InputNumber min={1} max={100000} precision={0} style={{ width: "100%" }} /></Form.Item>
      </Space>
    </Form>
  </Modal>;
}

/** Staff manage sales; sellers join them with their own items. */
export default function FlashSales() {
  return useIsVendor() ? <SellerView /> : <StaffView />;
}

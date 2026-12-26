import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Empty, Form, Input, InputNumber, Modal, Progress, Select, Space, Table, Tag, message } from "../../ui";
import dayjs, { type Dayjs } from "dayjs";
import { useDeferredValue, useState } from "react";
import { FiEdit2, FiMousePointer, FiPlus, FiTrendingUp } from "react-icons/fi";
import { dateLabel, money, vendorApi } from "../../api/admin";
import { apiGet, apiPatch, apiPost, getAuthError } from "../../api/auth";
import { toPaise, useCan, useIsVendor } from "../../components/roles";
import { PageHero, QueryView } from "../../components/ui";

type Status = "active" | "paused" | "ended" | "blocked";
interface Campaign { id: string; productId: string; name: string; productName: string; slug: string; productStatus: string; storeName: string; bidPerClick: number; dailyBudget: number; startsAt: string; endsAt: string | null; status: Status; staffNote: string | null; impressions30: number; clicks30: number; spend30: number; spendToday: number; spendTotal: number }
const STATUS: Record<Status, [string, string]> = { active: ["Running", "green"], paused: ["Paused", "gold"], ended: ["Ended", "default"], blocked: ["Stopped by marketplace", "red"] };
const ctr = (c: Campaign) => (c.impressions30 ? `${((c.clicks30 / c.impressions30) * 100).toFixed(1)}%` : "—");

const api = {
  vendorList: () => apiGet<Campaign[]>("/vendor/ads/campaigns"),
  create: (d: Record<string, unknown>) => apiPost<{ id: string }>("/vendor/ads/campaigns", d),
  update: (id: string, d: Record<string, unknown>) => apiPatch<{ ok: true }>(`/vendor/ads/campaigns/${id}`, d),
  adminList: () => apiGet<Campaign[]>("/admin/ads/campaigns"),
  totals: () => apiGet<{ today: number; last30: number; clicks30: number; impressions30: number }>("/admin/ads/totals"),
  action: (id: string, action: "block" | "unblock", note?: string) => apiPost<{ ok: true }>(`/admin/ads/campaigns/${id}/action`, { action, note }),
};

const statsColumns = [
  { title: "Last 30 days", render: (_: unknown, c: Campaign) => <><div>{c.impressions30.toLocaleString("en-IN")} views · {c.clicks30.toLocaleString("en-IN")} clicks</div><small className="modal-copy">CTR {ctr(c)}</small></> },
  { title: "Spend", align: "right" as const, render: (_: unknown, c: Campaign) => <><div><strong>{money(c.spend30)}</strong>{c.clicks30 > 0 && <small className="modal-copy"> · {money(Math.round(c.spend30 / c.clicks30))}/click</small>}</div>
    <Progress percent={c.dailyBudget ? Math.min(100, Math.round((c.spendToday / c.dailyBudget) * 100)) : 0} size="small" showInfo={false} status={c.spendToday >= c.dailyBudget ? "exception" : "normal"} />
    <small className="modal-copy">today {money(c.spendToday)} of {money(c.dailyBudget)}{c.status === "active" && c.spendToday >= c.dailyBudget ? " · budget used up" : ""}</small></> },
];

function SellerView() {
  const canSpend = useCan("store.payouts");
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["vendor-ads"], queryFn: api.vendorList });
  const [creating, setCreating] = useState(false); const [editing, setEditing] = useState<Campaign | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["vendor-ads"] });
  const all = q.data ?? [];
  const sum = (k: "impressions30" | "clicks30" | "spend30" | "spendToday") => all.reduce((n, c) => n + c[k], 0);
  const running = all.filter((c) => c.status === "active").length;
  const update = useMutation({ mutationFn: ({ id, d }: { id: string; d: Record<string, unknown> }) => api.update(id, d), onSuccess: () => { message.success("Campaign updated"); refresh(); }, onError: (e) => message.error(getAuthError(e)) });
  return <div className="modern-page">
    <PageHero kicker="My store" title="Sponsored products" description="Show your listings at the top of matching searches and categories. You pay only when a shopper clicks, at most your bid, never past your daily budget.">
      {canSpend && <Button type="primary" icon={<FiPlus />} onClick={() => setCreating(true)}>New campaign</Button>}
    </PageHero>
    <Alert style={{ marginBottom: 12 }} type="info" showIcon message="How you're charged" description="Each shopper's first click per campaign per day is charged (repeat clicks and your own team's clicks are free). Each day's spend is deducted from your earnings the next morning and shows in Earnings → Ledger as Advertising. Budgets reset at midnight (IST)." />
    {!canSpend && <Alert style={{ marginBottom: 12 }} type="warning" showIcon message="Only the store owner can start campaigns, because they spend your earnings." />}
    {all.length > 0 && <section className="catalog-summary-grid">
      <article><span><FiTrendingUp /></span><div><small>Running</small><strong>{running} of {all.length}</strong><em>campaigns</em></div></article>
      <article><span><FiMousePointer /></span><div><small>Clicks (30 days)</small><strong>{sum("clicks30").toLocaleString("en-IN")}</strong><em>{sum("impressions30").toLocaleString("en-IN")} views · CTR {sum("impressions30") ? ((sum("clicks30") / sum("impressions30")) * 100).toFixed(1) : "0"}%</em></div></article>
      <article><span><FiTrendingUp /></span><div><small>Spend (30 days)</small><strong>{money(sum("spend30"))}</strong><em>{sum("clicks30") ? `${money(Math.round(sum("spend30") / sum("clicks30")))} per click on average` : "No paid clicks yet"}</em></div></article>
      <article><span><FiTrendingUp /></span><div><small>Today</small><strong>{money(sum("spendToday"))}</strong><em>Deducted from earnings tomorrow</em></div></article>
    </section>}
    {all.some((c) => c.status === "active" && c.productStatus !== "active") && <Alert style={{ marginBottom: 12 }} type="warning" showIcon message="Some running campaigns promote a listing that isn't live" description="They don't show (and cost nothing) until the listing is live again. Fix the listing or pause the campaign." />}
    <QueryView query={q} label="campaigns">
      <article className="panel directory-panel">
        <Table<Campaign> rowKey="id" dataSource={q.data} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 960 }} locale={{ emptyText: <Empty description={canSpend ? <span>No campaigns yet. <Button size="small" type="link" onClick={() => setCreating(true)}>Promote a listing</Button></span> : "No campaigns yet"} /> }} columns={[
          { title: "Campaign", render: (_, c) => <><strong>{c.name}</strong><div><small>{c.productName}{c.productStatus !== "active" && <Tag color="orange" style={{ marginLeft: 6 }}>listing not live</Tag>}</small></div></> },
          { title: "Bid", render: (_, c) => `${money(c.bidPerClick)} / click` },
          ...statsColumns,
          { title: "Status", render: (_, c) => <><Tag color={STATUS[c.status][1]}>{STATUS[c.status][0]}</Tag>{c.staffNote && <div><small className="modal-copy">{c.staffNote}</small></div>}{c.endsAt && <div><small>until {dateLabel(c.endsAt)}</small></div>}</> },
          { title: "", render: (_, c) => canSpend && (c.status === "active" || c.status === "paused") && <Space>
            <Button size="small" icon={<FiEdit2 />} aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)} />
            <Button size="small" onClick={() => update.mutate({ id: c.id, d: { status: c.status === "active" ? "paused" : "active" } })}>{c.status === "active" ? "Pause" : "Resume"}</Button>
            <Button size="small" danger onClick={() => Modal.confirm({ title: "End this campaign?", content: "It stops for good; today's clicks are still billed.", okText: "End", okButtonProps: { danger: true }, onOk: () => update.mutateAsync({ id: c.id, d: { status: "ended" } }) })}>End</Button>
          </Space> },
        ]} />
      </article>
    </QueryView>
    <CreateModal open={creating} onClose={() => setCreating(false)} onDone={refresh} />
    <EditModal campaign={editing} onClose={() => setEditing(null)} onDone={refresh} />
  </div>;
}

/** Change the bid, budget or end date of a running or paused campaign. */
function EditModal({ campaign: c, onClose, onDone }: { campaign: Campaign | null; onClose: () => void; onDone: () => void }) {
  const [form] = Form.useForm<{ name: string; bid: number; budget: number; endsAt?: Dayjs | null }>();
  const save = useMutation({
    mutationFn: (v: { name: string; bid: number; budget: number; endsAt?: Dayjs | null }) => api.update(c!.id, { name: v.name.trim(), bidPerClick: toPaise(v.bid), dailyBudget: toPaise(v.budget), endsAt: v.endsAt ? v.endsAt.endOf("day").toISOString() : null }),
    onSuccess: () => { message.success("Campaign updated. New bids apply to the next search."); onClose(); onDone(); }, onError: (e) => message.error(getAuthError(e)),
  });
  return <Modal open={Boolean(c)} title={c ? `Edit "${c.name}"` : ""} okText="Save" confirmLoading={save.isPending} onCancel={onClose} onOk={() => form.submit()} destroyOnHidden
    afterOpenChange={(o) => { if (o && c) form.setFieldsValue({ name: c.name, bid: c.bidPerClick / 100, budget: c.dailyBudget / 100, endsAt: c.endsAt ? dayjs(c.endsAt) : null }); }}>
    {c && <p className="modal-copy">Promoting <strong>{c.productName}</strong>. Spent today: {money(c.spendToday)}.</p>}
    <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
      <Form.Item name="name" label="Campaign name" rules={[{ required: true, whitespace: true, min: 2, max: 120 }]}><Input /></Form.Item>
      <BidBudget />
      <Form.Item name="endsAt" label="End date" extra="Clear it to run until you pause or end it."><DatePicker style={{ width: "100%" }} allowClear disabledDate={(d) => d.isBefore(dayjs(), "day")} /></Form.Item>
    </Form>
  </Modal>;
}

/** Bid and daily budget fields with the same limits as the API. */
function BidBudget() {
  const form = Form.useFormInstance();
  const bid = Form.useWatch("bid", form) as number | undefined; const budget = Form.useWatch("budget", form) as number | undefined;
  return <>
    <Space style={{ width: "100%" }} styles={{ item: { flex: 1 } }}>
      <Form.Item name="bid" label="Max per click (₹)" rules={[{ required: true, message: "Enter a bid" }]} extra="₹1 – ₹500. Higher bids show first."><InputNumber min={1} max={500} precision={2} style={{ width: "100%" }} /></Form.Item>
      <Form.Item name="budget" label="Daily budget (₹)" dependencies={["bid"]} rules={[{ required: true, message: "Enter a budget" }, ({ getFieldValue }) => ({ validator: (_, v?: number) => (!v || v >= (getFieldValue("bid") ?? 0) ? Promise.resolve() : Promise.reject(new Error("Must cover at least one click"))) })]}><InputNumber min={1} max={100000} precision={2} style={{ width: "100%" }} /></Form.Item>
    </Space>
    {bid && budget && budget >= bid ? <p className="modal-copy" style={{ marginTop: -6 }}>Up to {Math.floor(budget / bid)} paid clicks a day; at most ₹{(budget * 30).toLocaleString("en-IN")} in 30 days.</p> : null}
  </>;
}

function CreateModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search);
  const products = useQuery({ queryKey: ["vendor-products-for-ads", term], queryFn: () => vendorApi.products.list({ search: term || undefined, status: "active", limit: 20 }), enabled: open });
  const [form] = Form.useForm();
  const create = useMutation({ mutationFn: api.create, onSuccess: () => { message.success("Campaign started. It shows in matching searches within a few minutes."); form.resetFields(); onClose(); onDone(); }, onError: (e) => message.error(getAuthError(e)) });
  return <Modal open={open} title="New sponsored campaign" okText="Start campaign" confirmLoading={create.isPending} onCancel={onClose} onOk={() => form.submit()} destroyOnHidden>
    <Form form={form} layout="vertical" initialValues={{ bid: 5, budget: 200 }}
      onFinish={(v: { productId: string; name: string; bid: number; budget: number; endsAt?: Dayjs }) => create.mutate({ productId: v.productId, name: v.name, bidPerClick: toPaise(v.bid), dailyBudget: toPaise(v.budget), endsAt: v.endsAt?.endOf("day").toISOString() })}>
      <Form.Item name="productId" label="Listing to promote" rules={[{ required: true, message: "Choose a listing" }]}>
        <Select showSearch filterOption={false} onSearch={setSearch} loading={products.isFetching} placeholder="Search your live products"
          options={(products.data?.items ?? []).map((p) => ({ value: p.id, label: p.name }))}
          onChange={(_, o) => { if (!form.getFieldValue("name")) form.setFieldValue("name", (o as { label?: string })?.label?.slice(0, 120)); }} />
      </Form.Item>
      <Form.Item name="name" label="Campaign name" rules={[{ required: true, min: 2, max: 120 }]}><Input /></Form.Item>
      <BidBudget />
      <Form.Item name="endsAt" label="End date (optional)" extra="Leave empty to run until you pause or end it."><DatePicker style={{ width: "100%" }} disabledDate={(d) => d.isBefore(dayjs(), "day")} /></Form.Item>
    </Form>
  </Modal>;
}

function StaffView() {
  const canManage = useCan("coupons.manage");
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-ads"], queryFn: api.adminList });
  const totals = useQuery({ queryKey: ["admin-ads-totals"], queryFn: api.totals });
  const [blocking, setBlocking] = useState<Campaign | null>(null);
  const [note, setNote] = useState("");
  const act = useMutation({ mutationFn: ({ id, action, note: n }: { id: string; action: "block" | "unblock"; note?: string }) => api.action(id, action, n), onSuccess: () => { message.success("Done"); setBlocking(null); setNote(""); qc.invalidateQueries({ queryKey: ["admin-ads"] }); }, onError: (e) => message.error(getAuthError(e)) });
  const t = totals.data;
  return <div className="modern-page">
    <PageHero kicker="Marketing" title="Sponsored products" description="Seller ad campaigns shown at the top of matching searches and categories. Spend is charged to sellers' earnings daily and counted as marketplace income." />
    {t && <section className="catalog-summary-grid">
      <article><span><FiTrendingUp /></span><div><small>Ad income today</small><strong>{money(t.today)}</strong><em>Posted to ledgers tomorrow</em></div></article>
      <article><span><FiTrendingUp /></span><div><small>Last 30 days</small><strong>{money(t.last30)}</strong><em>{t.clicks30.toLocaleString("en-IN")} paid clicks</em></div></article>
      <article><span><FiTrendingUp /></span><div><small>Views (30 days)</small><strong>{t.impressions30.toLocaleString("en-IN")}</strong><em>CTR {t.impressions30 ? ((t.clicks30 / t.impressions30) * 100).toFixed(1) : "0"}%</em></div></article>
    </section>}
    <QueryView query={q} label="campaigns">
      <article className="panel directory-panel">
        <Table<Campaign> rowKey="id" dataSource={q.data} pagination={{ pageSize: 25, hideOnSinglePage: true }} scroll={{ x: 960 }} locale={{ emptyText: <Empty description="No seller has started a campaign yet" /> }} columns={[
          { title: "Campaign", render: (_, c) => <><strong>{c.name}</strong><div><small>{c.productName}</small></div></> },
          { title: "Seller", dataIndex: "storeName" },
          { title: "Bid", render: (_, c) => money(c.bidPerClick) },
          ...statsColumns,
          { title: "Status", render: (_, c) => <><Tag color={STATUS[c.status][1]}>{STATUS[c.status][0]}</Tag>{c.staffNote && <div><small className="modal-copy">{c.staffNote}</small></div>}</> },
          ...(canManage ? [{ title: "", render: (_: unknown, c: Campaign) => c.status === "blocked" ? <Button size="small" onClick={() => act.mutate({ id: c.id, action: "unblock" })}>Allow (paused)</Button> : c.status !== "ended" && <Button size="small" danger onClick={() => setBlocking(c)}>Stop</Button> }] : []),
        ]} />
      </article>
    </QueryView>
    <Modal open={Boolean(blocking)} title={`Stop "${blocking?.name ?? ""}"?`} okText="Stop campaign" okButtonProps={{ danger: true, disabled: note.trim().length < 5 }} confirmLoading={act.isPending} onCancel={() => { setBlocking(null); setNote(""); }} onOk={() => blocking && act.mutate({ id: blocking.id, action: "block", note: note.trim() })}>
      <p className="modal-copy">The ad stops showing right away. The seller sees your reason; clicks already made today are still billed.</p>
      <Input.TextArea rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. The listing's title is misleading" />
    </Modal>
  </div>;
}

export default function Sponsored() {
  return useIsVendor() ? <SellerView /> : <StaffView />;
}

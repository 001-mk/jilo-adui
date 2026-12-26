import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Empty, Input, InputNumber, Modal, Segmented, Select, Space, Table, Tag, message } from "../../ui";
import { FiAlertOctagon, FiCheckCircle, FiCreditCard, FiDownload, FiPercent, FiRotateCcw, FiSearch, FiTruck, FiXCircle } from "react-icons/fi";
import { dateLabel, money } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { disputesApi, paymentsApi, reportsApi, type CodRow, type Dispute, type DisputeStatus, type PaymentRow, type WebhookRow } from "../../api/operations";
import { PageHero, QueryView, StatusTag } from "../../components/ui";
import { useCan } from "../../components/roles";

type Tab = "payments" | "cod" | "disputes" | "webhooks";
const PAYMENT_COLORS: Record<string, string> = { captured: "green", failed: "red", created: "default" };

/** Money coming in: online payments and refunds, cash-on-delivery collections, and the gateway webhook log. */
export default function Transactions() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab) || "payments");
  const canExport = useCan("reports.export");
  const summary = useQuery({ queryKey: ["payments-summary"], queryFn: () => paymentsApi.summary() });
  const s = summary.data;
  return <div className="modern-page">
    <PageHero kicker="Finance" title="Transactions" description="Every online payment and refund, cash collected by couriers, and the payment events received from Razorpay. Last 30 days unless filtered.">
      {canExport && <Button icon={<FiDownload />} href={reportsApi.url(false, tab === "cod" ? "cod" : "payments", {})}>Export CSV</Button>}
    </PageHero>
    <section className="catalog-summary-grid">
      <article><span><FiCreditCard /></span><div><small>Collected online</small><strong>{money(s?.online.captured)}</strong><em>{s?.online.capturedCount ?? 0} payments</em></div></article>
      <article className={s?.online.failed ? "attention" : ""}><span><FiXCircle /></span><div><small>Failed payments</small><strong>{s?.online.failed ?? 0}</strong><em>{s?.online.abandoned ?? 0} started, not completed</em></div></article>
      <article><span><FiRotateCcw /></span><div><small>Refunded</small><strong>{money(s?.refunded)}</strong><em>Order and return refunds</em></div></article>
      <article><span><FiPercent /></span><div><small>Gateway fees</small><strong>{money(s?.gatewayFees)}</strong><em>Razorpay fees incl. GST</em></div></article>
      <article className={s?.disputes.open ? "attention" : ""}><span><FiAlertOctagon /></span><div><small>Chargebacks</small><strong>{s?.disputes.open ?? 0} open</strong><em>{money(s?.disputes.lost)} lost · {money(s?.disputes.recovered)} recovered</em></div></article>
      <article className={s?.cod.toCollectCount ? "attention" : ""}><span><FiTruck /></span><div><small>COD to collect</small><strong>{money(s?.cod.toCollect)}</strong><em>{s?.cod.toCollectCount ?? 0} delivered · {money(s?.cod.inTransit)} in transit</em></div></article>
    </section>
    <div className="table-toolbar wrap"><Segmented value={tab} onChange={(v) => setTab(v as Tab)} options={[{ value: "payments", label: "Online payments" }, { value: "cod", label: "Cash on delivery" }, { value: "disputes", label: "Chargebacks" }, { value: "webhooks", label: "Webhook log" }]} /></div>
    {tab === "payments" && <Payments />}
    {tab === "cod" && <CashOnDelivery />}
    {tab === "disputes" && <Disputes />}
    {tab === "webhooks" && <Webhooks />}
  </div>;
}

function Payments() {
  const [status, setStatus] = useState("all"); const [search, setSearch] = useState(""); const [page, setPage] = useState(1);
  const params = { page, limit: 20, status: status === "all" ? undefined : status, search: search.trim() || undefined };
  const q = useQuery({ queryKey: ["payments", params], queryFn: () => paymentsApi.list(params), placeholderData: (o) => o });
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap">
      <Input prefix={<FiSearch />} allowClear placeholder="Order, payment id or email…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} style={{ maxWidth: 300 }} />
      <Segmented value={status} onChange={(v) => { setStatus(String(v)); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "captured", label: "Captured" }, { value: "failed", label: "Failed" }, { value: "created", label: "Not completed" }, { value: "refunded", label: "Refunded" }]} />
    </div>
    <QueryView query={q} label="payments">
      <Table rowKey="id" dataSource={q.data?.items ?? []} loading={q.isFetching} scroll={{ x: 900 }} locale={{ emptyText: <Empty description="No payments" /> }}
        pagination={{ current: page, pageSize: 20, total: q.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
          { title: "Date", render: (_: unknown, p: PaymentRow) => dateLabel(p.createdAt, true) },
          { title: "Order", render: (_: unknown, p: PaymentRow) => <span><Link to={`/orders?id=${p.orderId}`}>{p.orderNumber}</Link><br /><small className="modal-copy">{p.contactEmail}</small></span> },
          { title: "Gateway ids", render: (_: unknown, p: PaymentRow) => <small className="modal-copy">{p.providerPaymentId ?? "—"}<br />{p.providerOrderId}</small> },
          { title: "Amount", align: "right" as const, render: (_: unknown, p: PaymentRow) => <strong>{money(p.amount)}</strong> },
          { title: "Refunded", align: "right" as const, render: (_: unknown, p: PaymentRow) => (p.refunded ? money(p.refunded) : "—") },
          { title: "Status", render: (_: unknown, p: PaymentRow) => <span><Tag color={PAYMENT_COLORS[p.status]}>{p.status === "created" ? "not completed" : p.status}</Tag>{p.failureReason && <><br /><small className="modal-copy">{p.failureReason}</small></>}</span> },
        ]} />
    </QueryView>
  </article>;
}

function CashOnDelivery() {
  const canManage = useCan("payments.manage"); const client = useQueryClient();
  const [state, setState] = useState("pending"); const [page, setPage] = useState(1); const [selected, setSelected] = useState<string[]>([]);
  const [reference, setReference] = useState(""); const [open, setOpen] = useState(false);
  const params = { page, limit: 50, state };
  const q = useQuery({ queryKey: ["cod", params], queryFn: () => paymentsApi.cod(params), placeholderData: (o) => o });
  const rows = q.data?.items ?? [];
  const total = rows.filter((r) => selected.includes(r.id)).reduce((s, r) => s + r.total, 0);
  const save = useMutation({
    mutationFn: () => paymentsApi.remitted(selected, reference.trim()),
    onSuccess: (r) => { message.success(`${r.updated} packages marked as remitted (${money(r.amount)})`); setSelected([]); setReference(""); setOpen(false); ["cod", "payments-summary"].forEach((k) => client.invalidateQueries({ queryKey: [k] })); },
    onError: (e) => message.error(getAuthError(e)),
  });
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap">
      <Segmented value={state} onChange={(v) => { setState(String(v)); setPage(1); setSelected([]); }} options={[{ value: "pending", label: "Delivered, not remitted" }, { value: "in_transit", label: "Out for delivery" }, { value: "remitted", label: "Remitted" }]} />
      {canManage && state === "pending" && <Button type="primary" icon={<FiCheckCircle />} disabled={!selected.length} onClick={() => setOpen(true)}>Mark {selected.length || ""} remitted {selected.length ? `(${money(total)})` : ""}</Button>}
    </div>
    <Alert className="catalog-explainer" type="info" showIcon message="Match the courier's COD remittance report" description="Couriers pay collected cash in batches (usually weekly, with a UTR). Tick the packages in their report and record the UTR, so nothing collected goes missing." />
    <QueryView query={q} label="cash-on-delivery packages">
      <Table rowKey="id" dataSource={rows} loading={q.isFetching} scroll={{ x: 900 }} locale={{ emptyText: <Empty description="Nothing here" /> }}
        rowSelection={canManage && state === "pending" ? { selectedRowKeys: selected, onChange: (keys) => setSelected(keys as string[]) } : undefined}
        pagination={{ current: page, pageSize: 50, total: q.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
          { title: "Package", render: (_: unknown, r: CodRow) => <span><strong>{r.vendorOrderNumber}</strong><br /><small className="modal-copy">{r.storeName}</small></span> },
          { title: "Delivery", render: (_: unknown, r: CodRow) => r.deliveryMode === "local" ? <Tag color="cyan">Local delivery</Tag> : <span>{r.carrier ?? "—"}<br /><small className="modal-copy">{r.awb ? `AWB ${r.awb}` : ""}</small></span> },
          { title: "Status", render: (_: unknown, r: CodRow) => <StatusTag value={r.status} /> },
          { title: "Amount", align: "right" as const, render: (_: unknown, r: CodRow) => <strong>{money(r.total)}</strong> },
          { title: state === "remitted" ? "Remitted" : "Last update", render: (_: unknown, r: CodRow) => state === "remitted" ? <span>{dateLabel(r.codRemittedAt)}<br /><small className="modal-copy">{r.codRemittanceRef}</small></span> : dateLabel(r.updatedAt) },
        ]} />
    </QueryView>
    <Modal open={open} title="Record COD remittance" onCancel={() => setOpen(false)} onOk={() => save.mutate()} okText="Save" okButtonProps={{ disabled: reference.trim().length < 3 }} confirmLoading={save.isPending}>
      <Space orientation="vertical" style={{ width: "100%" }}>
        <p className="modal-copy">{selected.length} packages, {money(total)} in total.</p>
        <Input maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UTR / remittance reference" />
      </Space>
    </Modal>
  </article>;
}

function Webhooks() {
  const [provider, setProvider] = useState("all");
  const q = useQuery({ queryKey: ["webhooks", provider], queryFn: () => paymentsApi.webhooks(provider === "all" ? undefined : provider) });
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap"><Segmented value={provider} onChange={(v) => setProvider(String(v))} options={[{ value: "all", label: "All" }, { value: "razorpay", label: "Razorpay" }, { value: "razorpayx", label: "RazorpayX" }, { value: "shiprocket", label: "Shiprocket" }, { value: "resend", label: "Email" }]} /></div>
    <Alert className="catalog-explainer" type="info" showIcon message="Every verified webhook, once" description="Signatures are checked and duplicates ignored before an event is recorded here. If payments stop showing up, check the latest event time against the gateway dashboard." />
    <QueryView query={q} label="webhook events">
      <Table size="small" rowKey="id" dataSource={q.data ?? []} pagination={{ pageSize: 25, hideOnSinglePage: true }} locale={{ emptyText: <Empty description="No events received yet" /> }} columns={[
        { title: "Received", render: (_: unknown, w: WebhookRow) => dateLabel(w.receivedAt, true) },
        { title: "Source", dataIndex: "provider" },
        { title: "Event", render: (_: unknown, w: WebhookRow) => <Tag>{w.eventType}</Tag> },
        { title: "Event id", render: (_: unknown, w: WebhookRow) => <small className="modal-copy">{w.eventId}</small> },
      ]} />
    </QueryView>
  </article>;
}

const DISPUTE_COLORS: Record<DisputeStatus, string> = { open: "orange", under_review: "blue", action_required: "red", evidence_submitted: "cyan", won: "green", lost: "red", closed: "default" };

/** Card chargebacks from Razorpay. Respond with evidence in the Razorpay dashboard; recover lost ones from the seller at fault. */
function Disputes() {
  const client = useQueryClient(); const canRecover = useCan("adjustments.manage"); const canManage = useCan("payments.manage");
  const [status, setStatus] = useState<DisputeStatus | "all">("all");
  const q = useQuery({ queryKey: ["disputes", status], queryFn: () => disputesApi.list(status === "all" ? undefined : status) });
  const [recovering, setRecovering] = useState<Dispute | null>(null);
  const [form, setForm] = useState<{ vendorOrderId?: string; amount: number | null; note: string }>({ amount: null, note: "" });
  const refresh = () => ["disputes", "payments-summary"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const recover = useMutation({
    mutationFn: () => disputesApi.recover(recovering!.id, { vendorOrderId: form.vendorOrderId!, amount: Math.round((form.amount ?? 0) * 100), note: form.note.trim() }),
    onSuccess: () => { message.success("Charged to the seller's ledger"); setRecovering(null); refresh(); }, onError: (e) => message.error(getAuthError(e)),
  });
  const mark = useMutation({ mutationFn: (d: { id: string; status: DisputeStatus }) => disputesApi.update(d.id, { status: d.status }), onSuccess: refresh, onError: (e) => message.error(getAuthError(e)) });
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap"><Segmented value={status} onChange={(v) => setStatus(v as DisputeStatus | "all")} options={[{ value: "all", label: "All" }, { value: "open", label: "Open" }, { value: "action_required", label: "Action required" }, { value: "lost", label: "Lost" }, { value: "won", label: "Won" }]} /></div>
    <Alert className="catalog-explainer" type="info" showIcon message="Chargebacks arrive from Razorpay webhooks" description="Upload evidence (invoice, delivery proof, tracking) in the Razorpay dashboard before the respond-by date. If a chargeback is lost because the seller was at fault, recover it from their earnings here." />
    <QueryView query={q} label="chargebacks">
      <Table rowKey="id" dataSource={q.data ?? []} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 900 }} locale={{ emptyText: <Empty description="No chargebacks" /> }} columns={[
        { title: "Opened", render: (_: unknown, d: Dispute) => <span>{dateLabel(d.createdAt)}<br /><small className="modal-copy">{d.providerDisputeId}</small></span> },
        { title: "Order", render: (_: unknown, d: Dispute) => d.orderId ? <span><Link to={`/orders?id=${d.orderId}`}>{d.orderNumber}</Link><br /><small className="modal-copy">{d.contactEmail}</small></span> : <small className="modal-copy">{d.providerPaymentId}</small> },
        { title: "Reason", render: (_: unknown, d: Dispute) => d.reasonCode ?? "—" },
        { title: "Amount", align: "right" as const, render: (_: unknown, d: Dispute) => <span><strong>{money(d.amount)}</strong>{d.recovered > 0 && <><br /><small className="modal-copy">{money(d.recovered)} recovered</small></>}</span> },
        { title: "Respond by", render: (_: unknown, d: Dispute) => d.respondBy ? <Tag color={new Date(d.respondBy).getTime() - Date.now() < 3 * 86_400_000 ? "red" : "default"}>{dateLabel(d.respondBy)}</Tag> : "—" },
        { title: "Status", render: (_: unknown, d: Dispute) => <Tag color={DISPUTE_COLORS[d.status]}>{d.status.replace("_", " ")}</Tag> },
        { title: "", render: (_: unknown, d: Dispute) => <Space>
          {canManage && ["open", "action_required", "under_review"].includes(d.status) && <Button size="small" onClick={() => mark.mutate({ id: d.id, status: "evidence_submitted" })}>Evidence sent</Button>}
          {canRecover && d.status === "lost" && d.recovered < d.amount && <Button size="small" danger onClick={() => { setRecovering(d); setForm({ vendorOrderId: d.packages?.[0]?.id, amount: (d.amount - d.recovered) / 100, note: "" }); }}>Recover from seller</Button>}
        </Space> },
      ]} />
    </QueryView>
    <Modal open={Boolean(recovering)} title="Recover a lost chargeback from the seller" onCancel={() => setRecovering(null)} onOk={() => recover.mutate()} okText="Charge seller" okButtonProps={{ danger: true, disabled: !form.vendorOrderId || !form.amount || form.note.trim().length < 5 }} confirmLoading={recover.isPending}>
      {recovering && <Space orientation="vertical" style={{ width: "100%" }}>
        <Select style={{ width: "100%" }} value={form.vendorOrderId} onChange={(v) => setForm({ ...form, vendorOrderId: v })} options={(recovering.packages ?? []).map((p) => ({ value: p.id, label: `${p.vendorOrderNumber} · ${p.storeName} · ${money(p.total)}${p.recovered ? " (already charged)" : ""}`, disabled: p.recovered > 0 }))} />
        <span>Amount ₹ <InputNumber min={1} max={(recovering.amount - recovering.recovered) / 100} precision={2} value={form.amount} onChange={(v) => setForm({ ...form, amount: typeof v === "number" ? v : null })} /></span>
        <Input.TextArea rows={2} maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Why the seller is responsible (shown in their ledger)" />
      </Space>}
    </Modal>
  </article>;
}

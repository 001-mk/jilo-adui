import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Descriptions, Drawer, Empty, Image, Input, InputNumber, Modal, Radio, Segmented, Select, Space, Switch, Table, Tag, message } from "../../ui";
import type { Dayjs } from "dayjs";
import { FiAlertTriangle, FiCheck, FiFileText, FiInbox, FiPackage, FiRefreshCw, FiRotateCcw, FiTruck, FiUserCheck, FiX } from "react-icons/fi";
import { dateLabel, money } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import {
  CONDITION_LABELS, PICKUP_LABELS, RESPONSIBILITY_LABELS, returnsApi,
  type ClaimStatus, type CourierClaim, type InventoryAdjustment, type ItemCondition, type PickupStatus, type Responsibility, type ReturnDecision, type ReturnRequest, type ReturnStatus,
} from "../../api/commerce";
import { PageHero, QueryView, StatusTag } from "../../components/ui";
import { useCan, useIsVendor } from "../../components/roles";

type Filter = ReturnStatus | "all" | "escalated" | "refund_due" | "needs_decision";
type Tab = "returns" | "claims" | "stock" | "report";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "requested", label: "Waiting" }, { value: "approved", label: "Approved" }, { value: "received", label: "Received" },
  { value: "rejected", label: "Rejected" }, { value: "all", label: "All" },
];
const RESPONSIBILITY_COLORS: Record<Responsibility, string> = { pending: "orange", vendor: "volcano", customer_policy: "blue", courier: "purple", company: "geekblue", customer: "default" };
const SHORT_RESPONSIBILITY: Record<Responsibility, string> = { pending: "Undecided", vendor: "Seller", customer_policy: "Customer's choice", courier: "Courier", company: "Marketplace", customer: "Customer misuse" };
const rupees = (paise: number | undefined) => (paise ?? 0) / 100;
const paise = (r: number | null | undefined) => Math.round((r ?? 0) * 100);

/** Returns, refunds, replacements and damage: sellers approve and inspect; the marketplace decides who pays. */
export default function Returns() {
  const vendor = useIsVendor(); const canManage = useCan("returns.refund"); const canDecide = useCan("returns.decide"); const client = useQueryClient();
  const api = vendor ? returnsApi.vendor : returnsApi.admin;
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>((params.get("tab") as Tab) || "returns");
  const [filter, setFilter] = useState<Filter>("requested"); const [page, setPage] = useState(1); const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(params.get("id"));
  useEffect(() => { const id = params.get("id"); if (id) { setSelectedId(id); setFilter("all"); setTab("returns"); } }, [params]);

  const query: Record<string, unknown> = { page, limit: 15, ...(search ? { search } : {}) };
  if (filter === "escalated") { query.status = "rejected"; query.escalated = "true"; }
  else if (filter === "refund_due") query.status = "received";
  else if (filter === "needs_decision") query.limit = 100;
  else if (filter !== "all") query.status = filter;
  const list = useQuery({ queryKey: ["returns", vendor, query], queryFn: () => api.list(query), placeholderData: (old) => old, enabled: tab === "returns" });
  const stats = useQuery({ queryKey: ["return-stats", vendor], queryFn: api.stats });
  const items = (list.data?.items ?? []).filter((r) =>
    filter === "refund_due" ? r.resolution === "refund" && r.refundAmount > 0 && (r.refundStatus === "none" || r.refundStatus === "failed")
    : filter === "needs_decision" ? r.responsibility === "pending" && (r.status === "requested" || r.status === "approved")
    : true);
  const selected = items.find((r) => r.id === selectedId) ?? list.data?.items.find((r) => r.id === selectedId) ?? null;
  const close = () => { setSelectedId(null); if (params.get("id")) { params.delete("id"); setParams(params, { replace: true }); } };
  const refresh = () => ["returns", "return-stats", "nav-counts", "return-claims", "return-stock", "return-report"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));

  const columns = [
    { title: "Return", render: (_: unknown, r: ReturnRequest) => <span><strong>{r.returnNumber}</strong><br /><small className="modal-copy">Order {r.vendorOrderNumber}</small></span> },
    ...(!vendor ? [{ title: "Seller", render: (_: unknown, r: ReturnRequest) => r.vendor?.storeName ?? "—" }] : []),
    { title: "Items", render: (_: unknown, r: ReturnRequest) => <span>{r.items.map((i) => `${i.quantity} × ${i.productName}`).join(", ")}</span> },
    { title: "Reason", render: (_: unknown, r: ReturnRequest) => <span>{r.reasonLabel}<br /><Tag color={r.resolution === "replacement" ? "cyan" : "default"}>{r.resolution === "replacement" ? "Replacement" : "Refund"}</Tag></span> },
    { title: "Responsible", render: (_: unknown, r: ReturnRequest) => <Tag color={RESPONSIBILITY_COLORS[r.responsibility]}>{SHORT_RESPONSIBILITY[r.responsibility]}</Tag> },
    { title: "Value", align: "right" as const, render: (_: unknown, r: ReturnRequest) => money(r.grossAmount || r.refundAmount) },
    { title: "Requested", render: (_: unknown, r: ReturnRequest) => dateLabel(r.createdAt) },
    { title: "Status", render: (_: unknown, r: ReturnRequest) => <Space size={4} wrap><StatusTag value={r.status} />{r.escalated && r.status === "rejected" && <Tag color="red">Disputed</Tag>}{r.status === "approved" && r.pickupRequired && <Tag>{PICKUP_LABELS[r.pickupStatus]}</Tag>}{r.status === "received" && r.resolution === "refund" && r.refundAmount > 0 && r.refundStatus !== "processed" && <Tag color={r.refundStatus === "failed" ? "red" : "orange"}>Refund {r.refundStatus === "none" ? "due" : r.refundStatus}</Tag>}{vendor && r.status === "requested" && <small className="modal-copy" style={{ width: "100%" }}>Auto-approves in {autoIn(r)}</small>}</Space> },
  ];
  const s = stats.data;
  const autoHours = s?.autoApproveHours ?? 72;
  /** Time left before an unanswered request is approved automatically. */
  const autoIn = (r: ReturnRequest) => { const ms = new Date(r.createdAt).getTime() + autoHours * 3600_000 - Date.now(); if (ms <= 0) return "any moment"; const h = Math.floor(ms / 3600_000); return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : h >= 1 ? `${h} h` : `${Math.ceil(ms / 60_000)} min`; };
  const tabs = [{ value: "returns" as Tab, label: "Returns" }, ...(!vendor && canManage ? [{ value: "claims" as Tab, label: `Courier claims${s?.openClaims ? ` (${s.openClaims})` : ""}` }] : []), { value: "stock" as Tab, label: "Stock adjustments" }, ...(!vendor ? [{ value: "report" as Tab, label: "Report" }] : [])];
  return <div className="modern-page">
    <PageHero kicker={vendor ? "Seller Hub" : "Marketplace"} title="Returns" description={vendor ? `Approve or reject requests, track pickups and inspect items when they come back. The marketplace decides who pays for damage in transit; requests you don't answer are approved after ${autoHours >= 48 ? `${Math.round(autoHours / 24)} days` : `${autoHours} hours`}.` : "Decide who is responsible for each return, settle refunds and replacements, recover courier losses and keep damaged stock off the shelf."}>
      <div className="page-stat"><strong>{s?.requested ?? 0}</strong><span>Waiting for a decision</span></div>
    </PageHero>
    <section className="catalog-summary-grid">
      <article className={s?.requested ? "attention" : ""}><span><FiInbox /></span><div><small>Waiting</small><strong>{s?.requested ?? 0}</strong><em>Need approval</em></div></article>
      <article className={s?.pickupPending ? "attention" : ""}><span><FiTruck /></span><div><small>Pickups</small><strong>{s?.pickupPending ?? 0}</strong><em>To schedule or retry</em></div></article>
      {!vendor && <article className={s?.needsResponsibility ? "attention" : ""}><span><FiUserCheck /></span><div><small>Who pays?</small><strong>{s?.needsResponsibility ?? 0}</strong><em>Responsibility not decided</em></div></article>}
      {!vendor && <article className={s?.escalated ? "attention" : ""}><span><FiAlertTriangle /></span><div><small>Disputes</small><strong>{s?.escalated ?? 0}</strong><em>Customer contests a rejection</em></div></article>}
      {!vendor && <article className={s?.refundDue ? "attention" : ""}><span><FiRotateCcw /></span><div><small>Refunds to settle</small><strong>{s?.refundDue ?? 0}</strong><em>Cash on delivery or failed</em></div></article>}
      {vendor && <article><span><FiPackage /></span><div><small>On the way back</small><strong>{s?.approved ?? 0}</strong><em>Approved, not yet received</em></div></article>}
    </section>
    <div className="table-toolbar wrap"><Segmented value={tab} onChange={(v) => setTab(v as Tab)} options={tabs} /></div>
    {tab === "returns" && <article className="panel directory-panel">
      <div className="table-toolbar wrap"><Segmented value={filter} onChange={(v) => { setFilter(v as Filter); setPage(1); }} options={[...FILTERS.map((f) => (f.value === "requested" && s?.requested ? { ...f, label: `${f.label} (${s.requested})` } : f)), ...(!vendor ? [{ value: "needs_decision" as Filter, label: "Who pays?" }, { value: "escalated" as Filter, label: "Disputes" }, { value: "refund_due" as Filter, label: "Refunds to settle" }] : [])]} />
        <Input.Search allowClear placeholder="Return or order number" style={{ maxWidth: 240 }} onSearch={(v) => { setSearch(v.trim()); setPage(1); }} /></div>
      <QueryView query={list} label="returns">
        <Table rowKey="id" rowClassName="clickable-row" onRow={(r) => ({ onClick: () => setSelectedId(r.id) })} columns={columns} dataSource={items} loading={list.isFetching} scroll={{ x: 1000 }} locale={{ emptyText: <Empty description={search ? "No return matches that number" : filter === "requested" ? "Nothing waiting for you" : "No returns here"} /> }}
          pagination={filter === "needs_decision" ? { pageSize: 15, hideOnSinglePage: true } : { current: page, pageSize: 15, total: list.data?.total, showSizeChanger: false, onChange: setPage }} />
      </QueryView>
    </article>}
    {tab === "claims" && <CourierClaims onChanged={refresh} />}
    {tab === "stock" && <StockAdjustments vendor={vendor} />}
    {tab === "report" && <ReturnsReport />}
    <ReturnDrawer value={tab === "returns" ? selected : null} vendor={vendor} canManage={canManage} canDecide={canDecide} onClose={close} onChanged={refresh} />
  </div>;
}

function ReturnDrawer({ value: r, vendor, canManage, canDecide, onClose, onChanged }: { value: ReturnRequest | null; vendor: boolean; canManage: boolean; canDecide: boolean; onClose: () => void; onChanged: () => void }) {
  const api = vendor ? returnsApi.vendor : returnsApi.admin;
  const [note, setNote] = useState(""); const [rejecting, setRejecting] = useState(false); const [reference, setReference] = useState("");
  const [condition, setCondition] = useState<ItemCondition>("good"); const [pickupRequired, setPickupRequired] = useState(true);
  const [responsibility, setResponsibility] = useState<Responsibility>("pending"); const [penalty, setPenalty] = useState<number | null>(null); const [deduction, setDeduction] = useState<number | null>(null);
  const [pickup, setPickup] = useState<{ pickupStatus: PickupStatus; pickupCarrier: string; pickupAwb: string }>({ pickupStatus: "pending", pickupCarrier: "", pickupAwb: "" });
  useEffect(() => {
    setNote(""); setRejecting(false); setReference(""); setCondition("good"); setPickupRequired(r?.pickupRequired ?? true);
    setResponsibility(r?.responsibility ?? "pending"); setPenalty(r?.vendorPenalty ? rupees(r.vendorPenalty) : null); setDeduction(r?.customerDeduction ? rupees(r.customerDeduction) : null);
    setPickup({ pickupStatus: r?.pickupStatus ?? "pending", pickupCarrier: r?.pickupCarrier ?? "", pickupAwb: r?.pickupAwb ?? "" });
  }, [r?.id, r?.responsibility, r?.pickupRequired, r?.pickupStatus, r?.pickupCarrier, r?.pickupAwb, r?.vendorPenalty, r?.customerDeduction]);
  const onError = (e: unknown) => message.error(getAuthError(e));
  const done = (msg: string) => () => { message.success(msg); onChanged(); };
  const decide = useMutation({ mutationFn: (d: ReturnDecision) => api.decide(r!.id, d), onSuccess: (_, d) => done(d.action === "approve" ? "Return approved" : d.action === "reject" ? "Return rejected" : "Return completed")(), onError });
  const terms = useMutation({ mutationFn: () => returnsApi.admin.responsibility(r!.id, { responsibility, vendorPenalty: paise(penalty), customerDeduction: responsibility === "customer_policy" ? paise(deduction) : 0 }), onSuccess: done("Responsibility saved"), onError });
  const savePickup = useMutation({ mutationFn: () => api.pickup(r!.id, { pickupStatus: pickup.pickupStatus, pickupCarrier: pickup.pickupCarrier.trim() || undefined, pickupAwb: pickup.pickupAwb.trim() || undefined }), onSuccess: done("Pickup updated"), onError });
  const refunded = useMutation({ mutationFn: () => returnsApi.admin.markRefunded(r!.id, reference.trim()), onSuccess: done("Refund recorded"), onError });
  const retry = useMutation({ mutationFn: () => returnsApi.admin.retryRefund(r!.id), onSuccess: done("Refund retried"), onError });

  if (!r) return <Drawer open={false} onClose={onClose} />;
  const open = r.status === "requested" || r.status === "approved";
  const adminTerms = !vendor && canDecide ? { responsibility, vendorPenalty: paise(penalty), customerDeduction: responsibility === "customer_policy" ? paise(deduction) : 0 } : {};
  const effective = !vendor ? responsibility : r.responsibility;
  const sellerPays = effective === "vendor" || effective === "customer_policy";
  const refundPreview = Math.max(0, r.grossAmount - (effective === "customer_policy" ? paise(deduction) : 0));
  const receiveSummary = r.resolution === "replacement"
    ? "No refund: the customer gets the replacement package."
    : `${money(refundPreview)} will be refunded to the customer. ${sellerPays ? `The sale is reversed from ${vendor ? "your" : "the seller's"} earnings.` : `${vendor ? "You keep" : "The seller keeps"} the earning: the ${effective === "courier" ? "courier" : "marketplace"} covers it.`}`;

  return <Drawer size={660} open onClose={onClose} title={`Return ${r.returnNumber}`} extra={<Space><Tag color={r.resolution === "replacement" ? "cyan" : "default"}>{r.resolution === "replacement" ? "Replacement" : "Refund"}</Tag><StatusTag value={r.status} /></Space>}>
    <Space orientation="vertical" size="large" style={{ width: "100%" }}>
      {r.escalated && r.status === "rejected" && <Alert type="error" showIcon message="The customer disputes this rejection" description={r.escalationNote} />}
      {open && r.responsibility === "pending" && <Alert type="warning" showIcon message="Who is responsible hasn't been decided" description={vendor ? "The marketplace reviews damaged or unclear returns (for example damage in transit) before it can be completed. You can still approve and arrange pickup." : "Decide below before the return is completed: it sets who bears the cost."} />}
      {r.status === "received" && r.resolution === "refund" && r.refundAmount > 0 && r.refundStatus === "none" && <Alert type="warning" showIcon message="Refund to be paid manually" description="This was a cash-on-delivery order. Transfer the refund to the customer's bank or UPI and record the reference." />}
      {r.status === "received" && r.refundStatus === "failed" && <Alert type="error" showIcon message="The automatic refund failed" />}
      <Descriptions size="small" column={1} bordered items={[
        { label: "Order", children: `${r.vendorOrderNumber} (${r.paymentMethod === "cod" ? "cash on delivery" : "paid online"})` },
        ...(!vendor ? [{ label: "Seller", children: r.vendor?.storeName ?? "—" }] : []),
        { label: "Customer", children: r.customer ? `${r.customer.name} · ${r.customer.email}` : "—" },
        { label: "Reason", children: r.reasonLabel },
        { label: "Customer's note", children: r.comment ? <span className="pre-wrap">{r.comment}</span> : "—" },
        { label: "Requested", children: dateLabel(r.createdAt, true) },
        { label: "Responsible", children: <Tag color={RESPONSIBILITY_COLORS[r.responsibility]}>{RESPONSIBILITY_LABELS[r.responsibility]}</Tag> },
        ...(r.decisionNote ? [{ label: "Decision note", children: r.decisionNote }] : []),
        { label: "Pickup", children: <Space wrap>{PICKUP_LABELS[r.pickupStatus]}{r.pickupCarrier && <small className="modal-copy">{r.pickupCarrier}</small>}{r.pickupAwb && <small className="modal-copy">AWB {r.pickupAwb}</small>}</Space> },
        ...(r.inspectionCondition ? [{ label: "Inspection", children: <span><Tag color={r.inspectionCondition === "good" ? "green" : "red"}>{CONDITION_LABELS[r.inspectionCondition]}</Tag>{r.inspectionNote}</span> }] : []),
        ...(r.replacementVendorOrderId ? [{ label: "Replacement", children: <Link to={`/orders?id=${r.replacementVendorOrderId}`}>Open replacement package</Link> }] : []),
        { label: "Value", children: money(r.grossAmount) },
        ...(r.customerDeduction ? [{ label: "Return fee", children: `− ${money(r.customerDeduction)}` }] : []),
        ...(r.vendorPenalty ? [{ label: "Seller charge", children: money(r.vendorPenalty) }] : []),
        ...(r.resolution === "refund" ? [{ label: "Refund", children: <Space wrap><strong>{money(r.status === "received" ? r.refundAmount : r.grossAmount - r.customerDeduction)}</strong>{r.status === "received" && r.refundAmount > 0 && <StatusTag value={r.refundStatus} />}{r.refundReference && <small className="modal-copy">Ref {r.refundReference}</small>}</Space> }] : []),
      ]} />
      <Table size="small" rowKey="orderItemId" pagination={false} dataSource={r.items} columns={[
        { title: "Item", render: (_: unknown, i) => <span><strong>{i.productName}</strong><br /><small className="modal-copy">{i.variantTitle}</small></span> },
        { title: "Qty", dataIndex: "quantity", width: 60 },
        { title: "Value", align: "right" as const, render: (_: unknown, i) => money(i.amount) },
      ]} />
      {r.images.length > 0 && <div><h4>Photos from the customer</h4><Image.PreviewGroup><Space wrap>{r.images.map((src) => <Image key={src} src={src} width={96} height={96} style={{ objectFit: "cover", borderRadius: 10 }} />)}</Space></Image.PreviewGroup></div>}

      {!vendor && canDecide && (open || r.status === "rejected") && <section className="panel" style={{ padding: 16 }}>
        <h4>Who is responsible?</h4>
        <Radio.Group value={responsibility} onChange={(e) => setResponsibility(e.target.value as Responsibility)} style={{ display: "grid", gap: 6 }}>
          {(Object.keys(RESPONSIBILITY_LABELS) as Responsibility[]).map((k) => <Radio key={k} value={k}>{RESPONSIBILITY_LABELS[k]}</Radio>)}
        </Radio.Group>
        <p className="modal-copy" style={{ marginTop: 8 }}>{{
          pending: "Nothing is charged until you decide.",
          vendor: "Customer refunded or replaced; the seller's earning is reversed.",
          customer_policy: "Customer refunded (minus an optional return fee); the seller doesn't earn on the returned sale.",
          courier: "Customer refunded; the seller is compensated and a courier claim is opened to recover the loss.",
          company: "Customer refunded; the seller is compensated; the marketplace bears the cost.",
          customer: "Not returnable: reject the request with a reason.",
        }[responsibility]}</p>
        <Space wrap>
          <span>Seller charge ₹ <InputNumber min={0} max={100000} precision={2} value={penalty} onChange={(v) => setPenalty(typeof v === "number" ? v : null)} placeholder="0" /></span>
          {responsibility === "customer_policy" && <span>Return fee ₹ <InputNumber min={0} max={rupees(r.grossAmount)} precision={2} value={deduction} onChange={(v) => setDeduction(typeof v === "number" ? v : null)} placeholder="0" /></span>}
          {open && <Button loading={terms.isPending} onClick={() => terms.mutate()}>Save</Button>}
        </Space>
      </section>}

      {r.status === "requested" && !rejecting && <Space orientation="vertical" style={{ width: "100%" }}>
        <Space wrap><Switch checked={pickupRequired} onChange={setPickupRequired} /><span>{pickupRequired ? "Pick up the item from the customer" : "No pickup: customer keeps or disposes of it (low-value or perishable)"}</span></Space>
        <Space wrap>
          <Button type="primary" icon={<FiCheck />} loading={decide.isPending} disabled={!vendor && responsibility === "customer"} onClick={() => decide.mutate({ action: "approve", note: note.trim() || undefined, pickupRequired, ...adminTerms })}>{r.resolution === "replacement" ? "Approve & create replacement" : "Approve return"}</Button>
          <Button danger icon={<FiX />} onClick={() => setRejecting(true)}>Reject…</Button>
        </Space>
      </Space>}
      {r.status === "requested" && <Input.TextArea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={rejecting ? "Why can't this be returned? The customer will see this." : "Optional: pickup date or packing instructions"} />}
      {r.status === "requested" && rejecting && <Space><Button danger type="primary" disabled={note.trim().length < 5} loading={decide.isPending} onClick={() => decide.mutate({ action: "reject", note: note.trim(), ...adminTerms })}>Reject return</Button><Button onClick={() => setRejecting(false)}>Back</Button></Space>}

      {!vendor && r.status === "rejected" && <Button type="primary" icon={<FiCheck />} loading={decide.isPending} onClick={() => Modal.confirm({ title: "Overrule the seller and approve?", content: "The customer will be told to send the items back.", okText: "Approve return", onOk: () => decide.mutateAsync({ action: "approve", note: "Approved by marketplace support after review.", ...adminTerms }) })}>Overrule: approve return</Button>}

      {r.status === "approved" && r.pickupRequired && <section>
        <h4>Reverse pickup</h4>
        <Space wrap>
          <Select style={{ width: 190 }} value={pickup.pickupStatus} onChange={(v) => setPickup({ ...pickup, pickupStatus: v })} options={(["pending", "scheduled", "picked_up", "delivered", "failed"] as PickupStatus[]).map((v) => ({ value: v, label: PICKUP_LABELS[v] }))} />
          <Input style={{ width: 140 }} placeholder="Courier" maxLength={60} value={pickup.pickupCarrier} onChange={(e) => setPickup({ ...pickup, pickupCarrier: e.target.value })} />
          <Input style={{ width: 150 }} placeholder="Pickup AWB" maxLength={60} value={pickup.pickupAwb} onChange={(e) => setPickup({ ...pickup, pickupAwb: e.target.value })} />
          <Button icon={<FiTruck />} loading={savePickup.isPending} onClick={() => savePickup.mutate()}>Update</Button>
        </Space>
      </section>}

      {r.status === "approved" && <section>
        <h4>Inspection</h4>
        <Space orientation="vertical" style={{ width: "100%" }}>
          <Select style={{ width: 260 }} value={condition} onChange={setCondition} options={(Object.keys(CONDITION_LABELS) as ItemCondition[]).map((v) => ({ value: v, label: CONDITION_LABELS[v] }))} />
          <Input.TextArea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Inspection notes (seal broken, dents, expiry date…)" />
          {condition !== "good" && <small className="modal-copy">{`The items won't go back on sale; they're recorded as a ${condition} stock adjustment.`}</small>}
          <Button type="primary" icon={<FiPackage />} loading={decide.isPending} disabled={(vendor ? r.responsibility : responsibility) === "pending"} onClick={() => Modal.confirm({ title: "Complete this return?", content: receiveSummary, okText: "Complete", onOk: () => decide.mutateAsync({ action: "receive", condition, note: note.trim() || undefined, ...adminTerms }) })}>{r.pickupRequired ? "Items received & inspected" : "Complete return"}</Button>
        </Space>
      </section>}

      {!vendor && canManage && r.status === "received" && r.resolution === "refund" && r.refundAmount > 0 && (r.refundStatus === "none" || r.refundStatus === "failed") && <Space orientation="vertical" style={{ width: "100%" }}>
        {r.refundStatus === "failed" && r.paymentMethod === "razorpay" && <Button loading={retry.isPending} onClick={() => retry.mutate()}>Retry automatic refund</Button>}
        <Space.Compact style={{ width: "100%" }}><Input placeholder="Bank / UPI transaction reference" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} /><Button type="primary" disabled={reference.trim().length < 3} loading={refunded.isPending} onClick={() => refunded.mutate()}>Record manual refund</Button></Space.Compact>
      </Space>}

      {r.status === "received" && r.resolution === "refund" && <Button icon={<FiFileText />} href={api.creditNoteUrl(r.id)} target="_blank">GST credit note</Button>}
    </Space>
  </Drawer>;
}

const CLAIM_COLORS: Record<ClaimStatus, string> = { open: "orange", submitted: "blue", approved: "cyan", rejected: "red", settled: "green" };

function CourierClaims({ onChanged }: { onChanged: () => void }) {
  const [status, setStatus] = useState<ClaimStatus | "all">("open");
  const [editing, setEditing] = useState<CourierClaim | null>(null);
  const [form, setForm] = useState<{ status: ClaimStatus; recovered: number | null; note: string }>({ status: "submitted", recovered: null, note: "" });
  const claims = useQuery({ queryKey: ["return-claims", status], queryFn: () => returnsApi.admin.claims(status === "all" ? undefined : status) });
  const save = useMutation({
    mutationFn: () => returnsApi.admin.updateClaim(editing!.id, { status: form.status, amountRecovered: form.recovered == null ? undefined : paise(form.recovered), note: form.note.trim() || undefined }),
    onSuccess: () => { message.success("Claim updated"); setEditing(null); onChanged(); }, onError: (e) => message.error(getAuthError(e)),
  });
  const rows = claims.data ?? [];
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap"><Segmented value={status} onChange={(v) => setStatus(v as ClaimStatus | "all")} options={[{ value: "open", label: "Open" }, { value: "submitted", label: "Submitted" }, { value: "approved", label: "Approved" }, { value: "settled", label: "Settled" }, { value: "rejected", label: "Rejected" }, { value: "all", label: "All" }]} /></div>
    <Alert className="catalog-explainer" type="info" showIcon message="Opened automatically when a return damaged or lost in transit is completed" description="Send the courier the packaging photos, AWB and invoice value, then record what they pay back. Recovered money offsets what the marketplace paid the customer and the seller." />
    <QueryView query={claims} label="courier claims">
      <Table rowKey="id" dataSource={rows} pagination={{ pageSize: 15, hideOnSinglePage: true }} scroll={{ x: 800 }} locale={{ emptyText: <Empty description="No courier claims here" /> }} columns={[
        { title: "Return", render: (_: unknown, c: CourierClaim) => <span><Link to={`/returns?id=${c.returnRequestId}`}>{c.returnNumber}</Link><br /><small className="modal-copy">{c.storeName}</small></span> },
        { title: "Shipment", render: (_: unknown, c: CourierClaim) => <span>{c.carrier ?? "—"}<br /><small className="modal-copy">{c.awb ? `AWB ${c.awb}` : "No AWB"}</small></span> },
        { title: "Claimed", align: "right" as const, render: (_: unknown, c: CourierClaim) => money(c.amountClaimed) },
        { title: "Recovered", align: "right" as const, render: (_: unknown, c: CourierClaim) => money(c.amountRecovered) },
        { title: "Opened", render: (_: unknown, c: CourierClaim) => dateLabel(c.createdAt) },
        { title: "Status", render: (_: unknown, c: CourierClaim) => <Tag color={CLAIM_COLORS[c.status]}>{c.status}</Tag> },
        { title: "", render: (_: unknown, c: CourierClaim) => <Button size="small" onClick={() => { setEditing(c); setForm({ status: c.status === "open" ? "submitted" : c.status, recovered: c.amountRecovered ? rupees(c.amountRecovered) : null, note: c.note ?? "" }); }}>Update</Button> },
      ]} />
    </QueryView>
    <Modal open={Boolean(editing)} title={editing ? `Claim for ${editing.returnNumber}` : ""} onCancel={() => setEditing(null)} onOk={() => save.mutate()} okText="Save" confirmLoading={save.isPending}>
      <Space orientation="vertical" style={{ width: "100%" }}>
        <Select value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={(Object.keys(CLAIM_COLORS) as ClaimStatus[]).map((v) => ({ value: v, label: v }))} />
        <span>Recovered ₹ <InputNumber min={0} max={editing ? rupees(editing.amountClaimed) : undefined} precision={2} value={form.recovered} onChange={(v) => setForm({ ...form, recovered: typeof v === "number" ? v : null })} /></span>
        <Input.TextArea rows={3} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Courier reference, documents sent, outcome…" />
      </Space>
    </Modal>
  </article>;
}

function StockAdjustments({ vendor }: { vendor: boolean }) {
  const [condition, setCondition] = useState<ItemCondition | "all">("all");
  const params = condition === "all" ? {} : { condition };
  const rows = useQuery({ queryKey: ["return-stock", vendor, condition], queryFn: () => (vendor ? returnsApi.vendor.adjustments(params) : returnsApi.admin.adjustments(params)) });
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap"><Segmented value={condition} onChange={(v) => setCondition(v as ItemCondition | "all")} options={[{ value: "all", label: "All" }, ...(Object.keys(CONDITION_LABELS) as ItemCondition[]).map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) }))]} /></div>
    <QueryView query={rows} label="stock adjustments">
      <Table rowKey="id" dataSource={rows.data ?? []} pagination={{ pageSize: 20, hideOnSinglePage: true }} scroll={{ x: 800 }} locale={{ emptyText: <Empty description="Returned items are logged here after inspection" /> }} columns={[
        { title: "Product", render: (_: unknown, a: InventoryAdjustment) => <span><strong>{a.productName}</strong><br /><small className="modal-copy">{a.variant} · {a.sku}</small></span> },
        ...(!vendor ? [{ title: "Seller", dataIndex: "storeName" }] : []),
        { title: "Qty", dataIndex: "quantity", width: 60 },
        { title: "Condition", render: (_: unknown, a: InventoryAdjustment) => <Tag color={a.condition === "good" ? "green" : "red"}>{a.condition === "good" ? "Restocked" : a.condition}</Tag> },
        { title: "Return", render: (_: unknown, a: InventoryAdjustment) => a.returnNumber ?? "—" },
        { title: "Note", render: (_: unknown, a: InventoryAdjustment) => a.note ?? "—" },
        { title: "Date", render: (_: unknown, a: InventoryAdjustment) => dateLabel(a.createdAt) },
      ]} />
    </QueryView>
  </article>;
}

function ReturnsReport() {
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);
  const params = range ? { from: range[0].startOf("day").toISOString(), to: range[1].add(1, "day").startOf("day").toISOString() } : {};
  const report = useQuery({ queryKey: ["return-report", params], queryFn: () => returnsApi.admin.report(params) });
  const d = report.data;
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap"><DatePicker.RangePicker value={range} onChange={(v) => setRange(v && v[0] && v[1] ? [v[0], v[1]] : null)} allowClear /><small className="modal-copy">{range ? "" : "Last 30 days"}</small><Button icon={<FiRefreshCw />} onClick={() => report.refetch()} /></div>
    <QueryView query={report} label="returns report">
      {d && <Space orientation="vertical" size="large" style={{ width: "100%" }}>
        <section className="catalog-summary-grid">
          <article><span><FiRotateCcw /></span><div><small>Refunded</small><strong>{money(d.byParty.reduce((s, r) => s + r.refunded, 0))}</strong><em>{d.byParty.reduce((s, r) => s + r.returns, 0)} completed returns</em></div></article>
          <article className={d.marketplaceCost ? "attention" : ""}><span><FiAlertTriangle /></span><div><small>Marketplace cost</small><strong>{money(d.marketplaceCost)}</strong><em>Courier + our mistakes</em></div></article>
          <article><span><FiTruck /></span><div><small>Recovered from couriers</small><strong>{money(d.courier.recovered)}</strong><em>of {money(d.courier.claimed)} claimed · {d.courier.open} open</em></div></article>
          <article><span><FiPackage /></span><div><small>Back on sale</small><strong>{d.stock.restocked}</strong><em>{d.stock.notSellable} units written off</em></div></article>
        </section>
        <Table size="small" rowKey={(r) => `${r.responsibility}-${r.resolution}`} pagination={false} dataSource={d.byParty} locale={{ emptyText: <Empty description="No returns completed in this period" /> }} columns={[
          { title: "Responsible", render: (_: unknown, r: (typeof d.byParty)[number]) => <Tag color={RESPONSIBILITY_COLORS[r.responsibility]}>{SHORT_RESPONSIBILITY[r.responsibility]}</Tag> },
          { title: "Resolution", render: (_: unknown, r: (typeof d.byParty)[number]) => r.resolution === "replacement" ? "Replacement" : "Refund" },
          { title: "Returns", dataIndex: "returns" },
          { title: "Value", align: "right" as const, render: (_: unknown, r: (typeof d.byParty)[number]) => money(r.value) },
          { title: "Refunded", align: "right" as const, render: (_: unknown, r: (typeof d.byParty)[number]) => money(r.refunded) },
          { title: "Return fees", align: "right" as const, render: (_: unknown, r: (typeof d.byParty)[number]) => money(r.deductions) },
          { title: "Seller charges", align: "right" as const, render: (_: unknown, r: (typeof d.byParty)[number]) => money(r.penalties) },
        ]} />
      </Space>}
    </QueryView>
  </article>;
}

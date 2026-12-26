import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Empty, Form, Input, Modal, Segmented, Select, Space, Table, Tag, Tooltip, message } from "../ui";
import { FiLink, FiRefreshCw } from "react-icons/fi";
import { dateLabel, money } from "../api/admin";
import { getAuthError } from "../api/auth";
import { routeApi, type RouteTransfer } from "../api/commerce";
import { QueryView } from "./ui";
import { useCan } from "./roles";

const STATUS_COLOR: Record<string, string> = { activated: "green", requested: "blue", under_review: "blue", needs_clarification: "orange", suspended: "red", failed: "red", created: "blue", none: "default" };
const BUSINESS_TYPES = ["proprietorship", "individual", "partnership", "llp", "private_limited", "public_limited", "trust", "society", "ngo", "other", "not_yet_registered"];
const SUBCATEGORIES = [["ecommerce_marketplace", "General marketplace"], ["fashion_and_lifestyle", "Fashion & lifestyle"], ["grocery", "Grocery"], ["electronics_and_furniture", "Electronics & furniture"], ["books", "Books"], ["wholesale", "Wholesale"]];
const label = (s: string) => s.replace(/_/g, " ");

/** Seller drawer: connect the seller to Razorpay Route and follow activation. */
export function VendorRouteCard({ vendorId }: { vendorId: string }) {
  const client = useQueryClient(); const [form] = Form.useForm(); const [open, setOpen] = useState(false);
  const canConnect = useCan("vendors.payout_details"); const canRefresh = useCan("vendors.manage", "vendors.payout_details");
  const status = useQuery({ queryKey: ["route-status", vendorId], queryFn: () => routeApi.status(vendorId) });
  const onError = (e: unknown) => message.error(getAuthError(e));
  const done = (s: unknown) => { client.setQueryData(["route-status", vendorId], s); };
  const connect = useMutation({ mutationFn: (v: { businessType: string; stakeholderName: string; subcategory: string }) => routeApi.connect(vendorId, v), onSuccess: (s) => { done(s); setOpen(false); message.success("Linked account created. Razorpay reviews it before transfers start."); }, onError });
  const refresh = useMutation({ mutationFn: () => routeApi.refresh(vendorId), onSuccess: done, onError });
  const s = status.data;
  if (!s) return null;
  return <div>
    <h4>Razorpay Route</h4>
    {!s.enabled ? <p className="modal-copy">Route is switched off (ROUTE_ENABLED). This seller is paid through payouts.</p> : <Space orientation="vertical" style={{ width: "100%" }}>
      <Space wrap><Tag color={STATUS_COLOR[s.routeStatus ?? "none"] ?? "default"}>{s.routeStatus && s.routeStatus !== "none" ? label(s.routeStatus) : "Not connected"}</Tag>{s.routeAccountId && <small className="modal-copy">{s.routeAccountId}</small>}{s.routeUpdatedAt && <small className="modal-copy">updated {dateLabel(s.routeUpdatedAt, true)}</small>}</Space>
      {s.routeStatusReason && <Alert type="warning" showIcon message={s.routeStatusReason} />}
      {s.routeStatus === "activated" && <p className="modal-copy">Online orders are paid to this seller automatically, held until delivery plus the return window.</p>}
      <Space>
        {!s.routeAccountId && canConnect && <Button type="primary" icon={<FiLink />} onClick={() => setOpen(true)}>Connect to Route</Button>}
        {s.routeAccountId && canRefresh && <Button icon={<FiRefreshCw />} loading={refresh.isPending} onClick={() => refresh.mutate()}>Refresh status</Button>}
      </Space>
    </Space>}
    <Modal open={open} title="Connect seller to Razorpay Route" okText="Create linked account" confirmLoading={connect.isPending} onOk={() => form.submit()} onCancel={() => setOpen(false)} forceRender>
      <Alert type="info" showIcon style={{ marginBottom: 12 }} message="Uses the PAN, GSTIN, address and bank account the seller has on file. Razorpay verifies them before transfers start." />
      <Form form={form} layout="vertical" requiredMark={false} initialValues={{ businessType: "proprietorship", subcategory: "ecommerce_marketplace" }} onFinish={(v) => connect.mutate(v)}>
        <Form.Item name="stakeholderName" label="Owner name exactly as on the PAN" rules={[{ required: true, min: 2, max: 120 }]}><Input /></Form.Item>
        <div className="form-grid">
          <Form.Item name="businessType" label="Business type"><Select options={BUSINESS_TYPES.map((b) => ({ value: b, label: label(b) }))} /></Form.Item>
          <Form.Item name="subcategory" label="What they sell"><Select options={SUBCATEGORIES.map(([value, l]) => ({ value, label: l }))} /></Form.Item>
        </div>
      </Form>
    </Modal>
  </div>;
}

const transferColumns = (admin: boolean, onSync?: (id: string) => void, syncing?: string) => [
  { title: "Order", render: (_: unknown, t: RouteTransfer) => <span><strong>{t.vendorOrderNumber}</strong>{admin && <><br /><small className="modal-copy">{t.storeName}</small></>}</span> },
  { title: "Amount", align: "right" as const, render: (_: unknown, t: RouteTransfer) => <span>{money(t.amount)}{t.recoveryDeducted > 0 && <><br /><small className="modal-copy">{money(t.recoveryDeducted)} kept back</small></>}</span> },
  { title: "Reversed", align: "right" as const, render: (_: unknown, t: RouteTransfer) => (t.amountReversed ? money(t.amountReversed) : "—") },
  { title: "Status", render: (_: unknown, t: RouteTransfer) => <Space size={4} wrap><Tag color={t.status === "failed" ? "red" : t.status.includes("reversed") ? "orange" : "green"}>{label(t.status)}</Tag>{t.error && <Tooltip title={t.error}><Tag color="red">Error</Tag></Tooltip>}</Space> },
  { title: "Settlement", render: (_: unknown, t: RouteTransfer) => t.settlementStatus === "settled" ? <Tag color="green">Settled</Tag> : t.onHoldUntil ? <span>On hold until {dateLabel(t.onHoldUntil)}</span> : <span className="modal-copy">On hold until delivery</span> },
  { title: "Created", render: (_: unknown, t: RouteTransfer) => dateLabel(t.createdAt) },
  ...(onSync ? [{ title: "", width: 60, render: (_: unknown, t: RouteTransfer) => <Tooltip title="Check with Razorpay"><Button size="small" icon={<FiRefreshCw />} loading={syncing === t.id} onClick={() => onSync(t.id)} /></Tooltip> }] : []),
];

/** Finance → Route: every transfer, reconciliation and sellers who owe money. */
export function AdminRoutePanel() {
  const client = useQueryClient(); const [status, setStatus] = useState<string>("all"); const [page, setPage] = useState(1);
  const params = { page, limit: 20, ...(status !== "all" ? { status } : {}) };
  const list = useQuery({ queryKey: ["route-transfers", params], queryFn: () => routeApi.transfers(params), placeholderData: (o) => o });
  const owed = useQuery({ queryKey: ["route-recoveries"], queryFn: routeApi.recoveries });
  const sync = useMutation({ mutationFn: routeApi.sync, onSuccess: (r) => { message.success(`Razorpay says: ${label(r.status)}${r.settlementStatus ? `, ${label(r.settlementStatus)}` : ""}`); client.invalidateQueries({ queryKey: ["route-transfers"] }); }, onError: (e) => message.error(getAuthError(e)) });
  return <Space orientation="vertical" size="large" style={{ width: "100%" }}>
    {!!owed.data?.length && <Alert type="warning" showIcon message="Sellers who owe money" description={<span>{owed.data.map((o) => `${o.storeName}: ${money(o.owed)}`).join(" · ")}. Recovered automatically from their next transfers (or payouts).</span>} />}
    <Segmented value={status} onChange={(v) => { setStatus(String(v)); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "processed", label: "Processed" }, { value: "partially_reversed", label: "Partly reversed" }, { value: "reversed", label: "Reversed" }, { value: "failed", label: "Failed" }]} />
    <QueryView query={list} label="Route transfers">
      <Table rowKey="id" size="small" dataSource={list.data?.items} loading={list.isFetching} scroll={{ x: 900 }} locale={{ emptyText: <Empty description="No Route transfers yet" /> }} columns={transferColumns(true, (id) => sync.mutate(id), sync.isPending ? sync.variables : undefined)}
        pagination={{ current: page, pageSize: 20, total: list.data?.total, onChange: setPage, showSizeChanger: false }} />
    </QueryView>
  </Space>;
}

/** Seller earnings: what Route has paid, what is held, reversals and recoveries. */
export function VendorRoutePanel() {
  const canFinance = useCan("store.finance");
  const summary = useQuery({ queryKey: ["vendor-route"], queryFn: routeApi.vendorSummary, enabled: canFinance });
  const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ["vendor-route-transfers", page], queryFn: () => routeApi.vendorTransfers({ page, limit: 15 }), enabled: Boolean(summary.data?.routeAccountId) });
  const s = summary.data;
  if (!s?.enabled || !s.routeAccountId) return null;
  return <article className="panel directory-panel">
    <div className="panel-heading"><div><span>Razorpay Route</span><h3>Automatic payments</h3></div><Tag color={s.routeStatus === "activated" ? "green" : "orange"}>{label(s.routeStatus ?? "")}</Tag></div>
    <p className="modal-copy">Online orders are paid straight to your bank through Razorpay, held until delivery plus the return window. Cash-on-delivery earnings are still paid out as before.</p>
    <section className="stat-grid">
      <article className="stat-card"><div><span>Settled to your bank</span><h3>{money(s.settled)}</h3></div></article>
      <article className="stat-card"><div><span>On hold</span><h3>{money(s.pending)}</h3></div></article>
      <article className="stat-card"><div><span>Reversed (returns)</span><h3>{money(s.reversed)}</h3></div></article>
      <article className="stat-card"><div><span>Kept back to cover refunds</span><h3>{money(s.recovered)}</h3></div></article>
    </section>
    <QueryView query={list} label="transfers">
      <Table rowKey="id" size="small" dataSource={list.data?.items} scroll={{ x: 800 }} columns={transferColumns(false)} pagination={{ current: page, pageSize: 15, total: list.data?.total, onChange: setPage, showSizeChanger: false }} />
    </QueryView>
  </article>;
}

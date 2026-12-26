import { payoutApprovalApi } from "../../api/operations";
import { AdminRoutePanel } from "../../components/RoutePanels";
import TaxPanel from "../../components/TaxPanel";
import { useDeferredValue, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Alert, Button, Descriptions, Dropdown, Empty, Form, Input, InputNumber, Modal, Radio, Select, Skeleton, Space, Switch, Table, Tabs, Tag, Tooltip, message } from "../../ui";
import { FiCreditCard, FiDollarSign, FiDownload, FiMoreHorizontal, FiPlus, FiRefreshCcw, FiSearch, FiSend, FiSliders, FiTrendingUp } from "react-icons/fi";
import { marketplaceApi } from "../../api/marketplace";
import { LEDGER_TYPES, adminApi, dateLabel, exportCsv, money, opsApi, titleCase, type LedgerType, type Order, type Payout, type VendorBalanceRow } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { MfaNotice, PageHero, QueryView, StatusTag } from "../../components/ui";
import { toPaise } from "../../components/roles";
import VendorPicker from "../../components/VendorPicker";
import { ledgerColumns } from "../../components/ledgerColumns";
import { GmvChart, RevenueChart } from "./FinanceCharts";
import ProfitExpenses from "./ProfitExpenses";

const PAYOUT_STATUSES = ["pending", "processing", "paid", "failed", "cancelled"];
const PERIODS = [{ value: 7, label: "Last 7 days" }, { value: 30, label: "Last 30 days" }, { value: 90, label: "Last 90 days" }, { value: 365, label: "Last 12 months" }];
const refreshKeys = ["payouts", "vendor-balance", "ledger", "finance-summary", "finance-balances", "finance-trend"];

function Overview() {
  const [days, setDays] = useState(30);
  const period = useMemo(() => ({ from: new Date(Date.now() - days * 86400000).toISOString(), to: new Date().toISOString() }), [days]);
  const summary = useQuery({ queryKey: ["finance-summary", days], queryFn: () => marketplaceApi.financeSummary(period) });
  const trend = useQuery({ queryKey: ["finance-trend", Math.min(days, 365)], queryFn: () => opsApi.financeTrend(Math.min(days, 365)) });
  const s = summary.data;
  const takeRate = s && s.delivered.sales ? ((s.delivered.netRevenue / s.delivered.sales) * 100).toFixed(1) : null;
  return (
    <>
      <div className="table-toolbar"><Select value={days} onChange={setDays} options={PERIODS} style={{ minWidth: 170 }} aria-label="Period" /></div>
      {summary.isError && <Alert className="page-alert" type="warning" showIcon message={getAuthError(summary.error)} />}
      {summary.isLoading ? <Skeleton active /> : s && (
        <>
          <section className="kpi-row">
            <article className="kpi"><FiTrendingUp /><span><small>Net platform revenue</small><strong>{money(s.delivered.netRevenue)}</strong><em>{takeRate ? `${takeRate}% of delivered sales` : "Commission minus platform discounts"}</em></span></article>
            <article className="kpi"><FiDollarSign /><span><small>Order value placed (GMV)</small><strong>{money(s.orders.gmv)}</strong><em>{s.orders.count} orders · {s.orders.gmv ? Math.round((s.orders.codGmv / s.orders.gmv) * 100) : 0}% cash on delivery</em></span></article>
            <article className="kpi"><FiCreditCard /><span><small>Owed to sellers now</small><strong>{money(s.vendorPayablesNow)}</strong><em>Across all store balances</em></span></article>
            <article className="kpi"><FiRefreshCcw /><span><small>Refunds pending</small><strong>{money(s.refunds.pending)}</strong><em>{s.refunds.failedCount ? `${s.refunds.failedCount} failed — see Refunds` : `${money(s.refunds.processed)} refunded in period`}</em></span></article>
          </section>
          <div className="chart-grid">
            <article className="panel"><div className="panel-heading"><div><span>Daily</span><h3>Order value placed</h3></div></div>{trend.data ? <GmvChart data={trend.data} /> : <Skeleton active />}</article>
            <article className="panel"><div className="panel-heading"><div><span>Daily</span><h3>Net commission vs refunds</h3></div></div>{trend.data ? <RevenueChart data={trend.data} /> : <Skeleton active />}</article>
          </div>
          <Descriptions bordered size="small" column={{ xs: 1, md: 3 }} title="Breakdown for the period" items={[
            { label: "Orders placed", children: s.orders.count }, { label: "Cash on delivery value", children: money(s.orders.codGmv) }, { label: "Online payments captured", children: money(s.onlinePaymentsCaptured) },
            { label: "Shipments delivered", children: s.delivered.count }, { label: "Delivered sales", children: money(s.delivered.sales) }, { label: "Commission earned", children: money(s.delivered.commission) },
            { label: "Platform-funded discounts", children: money(s.delivered.platformDiscounts) }, { label: "Seller earnings", children: money(s.delivered.vendorEarnings) }, { label: "Refunds completed", children: money(s.refunds.processed) },
            { label: "Payouts paid", children: money(s.payouts.paid) }, { label: "Payouts in progress", children: money(s.payouts.inProgress) }, { label: "Failed payouts", children: s.payouts.failedCount },
          ]} />
        </>
      )}
    </>
  );
}

/** Create a payout for one store (from the Payouts tab or a balance row). */
function CreatePayoutModal({ open, vendorId, onClose }: { open: boolean; vendorId?: string; onClose: () => void }) {
  const client = useQueryClient(); const [form] = Form.useForm();
  const picked = Form.useWatch("vendorId", form);
  const balance = useQuery({ queryKey: ["vendor-balance", picked], queryFn: () => opsApi.vendorBalance(picked), enabled: Boolean(picked) && open });
  const create = useMutation({
    mutationFn: (v: { vendorId: string; amount?: number; note?: string }) => opsApi.createPayout({ vendorId: v.vendorId, amount: toPaise(v.amount), note: v.note?.trim() || undefined }),
    onSuccess: () => { message.success("Payout created"); onClose(); form.resetFields(); refreshKeys.forEach((k) => client.invalidateQueries({ queryKey: [k] })); },
    onError: (e) => message.error(getAuthError(e)),
  });
  return (
    <Modal open={open} title="Create payout" okText="Create payout" confirmLoading={create.isPending} onCancel={onClose} onOk={() => form.submit()} forceRender afterOpenChange={(o) => o && form.setFieldsValue({ vendorId, amount: undefined, note: undefined })}>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => create.mutate(v)}>
        <Form.Item name="vendorId" label="Store" rules={[{ required: true, message: "Choose a store" }]}><VendorPicker /></Form.Item>
        {balance.data && <p className="modal-copy">Available now: <strong>{money(balance.data.available)}</strong> · on hold {money(balance.data.onHold)}</p>}
        <Form.Item name="amount" label="Amount (₹)" extra="Leave empty to pay the whole available balance."><InputNumber min={1} max={balance.data ? balance.data.available / 100 : undefined} precision={2} style={{ width: "100%" }} /></Form.Item>
        <Form.Item name="note" label="Note"><Input.TextArea rows={2} maxLength={500} /></Form.Item>
      </Form>
    </Modal>
  );
}

function Balances({ onPay }: { onPay: (vendorId: string) => void }) {
  const [search, setSearch] = useState(""); const term = useDeferredValue(search); const [payable, setPayable] = useState(true); const [page, setPage] = useState(1);
  const params = { page, limit: 15, ...(term ? { search: term } : {}), ...(payable ? { payable: "true" } : {}) };
  const query = useQuery({ queryKey: ["finance-balances", params], queryFn: () => opsApi.balances(params), placeholderData: (old) => old });
  const columns = [
    { title: "Store", render: (_: unknown, b: VendorBalanceRow) => <span><Link to={`/vendors?id=${b.vendorId}`}><strong>{b.storeName}</strong></Link>{b.status !== "approved" && <><br /><StatusTag value={b.status} /></>}</span> },
    { title: "Available", align: "right" as const, render: (_: unknown, b: VendorBalanceRow) => <strong>{money(b.available)}</strong> },
    { title: "On hold", align: "right" as const, render: (_: unknown, b: VendorBalanceRow) => <Tooltip title="Earnings still inside the return window">{money(b.onHold)}</Tooltip> },
    { title: "Bank", render: (_: unknown, b: VendorBalanceRow) => (b.bankAccountLast4 ? `•••• ${b.bankAccountLast4}` : <Tag color="orange">Not added</Tag>) },
    { title: "Last paid", render: (_: unknown, b: VendorBalanceRow) => (b.lastPaidAt ? dateLabel(b.lastPaidAt) : "Never") },
    {
      title: "", width: 150, render: (_: unknown, b: VendorBalanceRow) => {
        const reason = b.payoutInProgress ? "A payout is already in progress" : !b.bankAccountLast4 ? "The store has no bank account" : b.status !== "approved" ? "Payouts go to active stores only" : b.available <= 0 ? "Nothing available yet" : "";
        return <Tooltip title={reason}><Button size="small" type="primary" icon={<FiSend />} disabled={Boolean(reason)} onClick={() => onPay(b.vendorId)}>{b.payoutInProgress ? "In progress" : "Pay out"}</Button></Tooltip>;
      },
    },
  ];
  return (
    <>
      <div className="table-toolbar">
        <Input prefix={<FiSearch />} placeholder="Search store…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} allowClear />
        <label className="inline-toggle"><Switch size="small" checked={payable} onChange={(v) => { setPayable(v); setPage(1); }} /> Only stores with money available</label>
        <Button icon={<FiDownload />} onClick={() => exportCsv("vendor-balances.csv", (query.data?.items ?? []).map((b) => ({ store: b.storeName, status: b.status, available: b.available / 100, onHold: b.onHold / 100, bank: b.bankAccountLast4 ? `****${b.bankAccountLast4}` : "", lastPaid: b.lastPaidAt, payoutInProgress: b.payoutInProgress })))}>Export</Button>
      </div>
      <QueryView query={query} label="balances">
        <Table rowKey="vendorId" columns={columns} dataSource={query.data?.items} loading={query.isFetching} scroll={{ x: 820 }} locale={{ emptyText: payable ? "No store has money waiting to be paid." : "No stores yet" }}
          pagination={{ current: page, pageSize: 15, total: query.data?.total, showSizeChanger: false, onChange: setPage }} />
      </QueryView>
    </>
  );
}

function Payouts({ vendorId, setVendorId, onCreate }: { vendorId?: string; setVendorId: (v?: string) => void; onCreate: () => void }) {
  const client = useQueryClient(); const [page, setPage] = useState(1); const [status, setStatus] = useState("all");
  const [paying, setPaying] = useState<Payout | null>(null); const [reference, setReference] = useState("");
  const params = { page, limit: 10, ...(status !== "all" ? { status } : {}), ...(vendorId ? { vendorId } : {}) };
  const payouts = useQuery({ queryKey: ["payouts", params], queryFn: () => opsApi.payouts(params), placeholderData: (old) => old });
  const refresh = () => refreshKeys.forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const onError = (e: unknown) => message.error(getAuthError(e));
  const markPaid = useMutation({ mutationFn: () => opsApi.markPaid(paying!.id, reference.trim()), onSuccess: () => { message.success("Marked as paid"); setPaying(null); setReference(""); refresh(); }, onError });
  const approve = useMutation({ mutationFn: payoutApprovalApi.approve, onSuccess: () => { message.success("Payout approved"); refresh(); }, onError });
  const cancel = useMutation({ mutationFn: opsApi.cancelPayout, onSuccess: () => { message.success("Payout cancelled; the amount is back in the store balance"); refresh(); }, onError });
  const columns = [
    { title: "Created", render: (_: unknown, p: Payout) => dateLabel(p.createdAt, true) },
    { title: "Store", render: (_: unknown, p: Payout) => <Link to={`/vendors?id=${p.vendorId}`}>{p.vendor?.storeName ?? p.vendorId.slice(0, 8)}</Link> },
    { title: "Amount", align: "right" as const, render: (_: unknown, p: Payout) => <strong>{money(p.amount)}</strong> },
    { title: "Method", render: (_: unknown, p: Payout) => (p.mode === "razorpayx" ? "RazorpayX (automatic)" : "Manual bank transfer") },
    { title: "Reference", render: (_: unknown, p: Payout) => p.reference || p.failureReason || p.note || "—" },
    { title: "Paid", render: (_: unknown, p: Payout) => (p.paidAt ? dateLabel(p.paidAt) : "—") },
    { title: "Status", render: (_: unknown, p: Payout) => <Space size={4} wrap><StatusTag value={p.status} />{p.approvalStatus === "pending" && <Tag color="orange">Needs 2nd approval</Tag>}</Space> },
    {
      title: "", width: 55, render: (_: unknown, p: Payout) => <Dropdown trigger={["click"]} menu={{ items: [
        ...(p.approvalStatus === "pending" ? [{ key: "approve", label: "Approve (second person)", onClick: () => Modal.confirm({ title: `Approve ${money(p.amount)} payout?`, content: "You must not be the person who created it. RazorpayX payouts are sent right away.", okText: "Approve", onOk: () => approve.mutateAsync(p.id) }) }] : []),
        { key: "paid", label: "Mark as paid", disabled: !(p.status === "pending" && p.mode === "manual" && p.approvalStatus !== "pending"), onClick: () => setPaying(p) },
        { key: "cancel", label: "Cancel payout", danger: true, disabled: p.status !== "pending", onClick: () => Modal.confirm({ title: "Cancel this payout?", content: `${money(p.amount)} returns to the store's available balance.`, okText: "Cancel payout", okButtonProps: { danger: true }, onOk: () => cancel.mutateAsync(p.id) }) },
      ] }}><Button type="text" icon={<FiMoreHorizontal />} aria-label="Actions" /></Dropdown>,
    },
  ];
  return (
    <>
      <div className="table-toolbar">
        <VendorPicker value={vendorId} onChange={setVendorId} status="" allowClear placeholder="All stores" />
        <Select value={status} onChange={(v) => { setStatus(v); setPage(1); }} style={{ minWidth: 160 }} options={[{ value: "all", label: "All statuses" }, ...PAYOUT_STATUSES.map((x) => ({ value: x, label: titleCase(x) }))]} />
        <Button icon={<FiDownload />} onClick={() => exportCsv("payouts.csv", (payouts.data?.items ?? []).map((p) => ({ created: p.createdAt, store: p.vendor?.storeName, amount: p.amount / 100, mode: p.mode, status: p.status, reference: p.reference, paidAt: p.paidAt })))}>Export</Button>
        <Button type="primary" icon={<FiPlus />} onClick={onCreate}>New payout</Button>
      </div>
      <QueryView query={payouts} label="payouts"><Table rowKey="id" columns={columns} dataSource={payouts.data?.items} loading={payouts.isFetching} scroll={{ x: 980 }} pagination={{ current: page, pageSize: 10, total: payouts.data?.total, showSizeChanger: false, onChange: setPage }} /></QueryView>
      <Modal open={Boolean(paying)} title="Mark payout as paid" okText="Mark paid" okButtonProps={{ loading: markPaid.isPending, disabled: reference.trim().length < 3 }} onCancel={() => setPaying(null)} onOk={() => markPaid.mutate()}>
        <p className="modal-copy">Confirm you transferred {money(paying?.amount)} to {paying?.vendor?.storeName ?? "the store"}. Enter the bank UTR / transfer reference.</p>
        <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UTR or reference" maxLength={100} />
      </Modal>
    </>
  );
}

function Ledger({ vendorId, setVendorId }: { vendorId?: string; setVendorId: (v?: string) => void }) {
  const client = useQueryClient(); const [form] = Form.useForm(); const [page, setPage] = useState(1); const [type, setType] = useState("all"); const [adjusting, setAdjusting] = useState(false);
  const params = { page, limit: 15, ...(type !== "all" ? { type } : {}), ...(vendorId ? { vendorId } : {}) };
  const ledger = useQuery({ queryKey: ["ledger", params], queryFn: () => opsApi.ledger(params), placeholderData: (old) => old });
  const balance = useQuery({ queryKey: ["vendor-balance", vendorId], queryFn: () => opsApi.vendorBalance(vendorId!), enabled: Boolean(vendorId) });
  const adjust = useMutation({
    mutationFn: (v: { vendorId: string; direction: "credit" | "debit"; amount: number; note: string }) => opsApi.adjust({ vendorId: v.vendorId, amount: (v.direction === "debit" ? -1 : 1) * toPaise(v.amount)!, note: v.note.trim() }),
    onSuccess: () => { message.success("Adjustment recorded"); setAdjusting(false); form.resetFields(); refreshKeys.forEach((k) => client.invalidateQueries({ queryKey: [k] })); },
    onError: (e) => message.error(getAuthError(e)),
  });
  return (
    <>
      <div className="table-toolbar">
        <VendorPicker value={vendorId} onChange={(v) => { setVendorId(v); setPage(1); }} status="" allowClear placeholder="All stores" />
        <Select value={type} onChange={(v) => { setType(v); setPage(1); }} style={{ minWidth: 170 }} options={[{ value: "all", label: "All entries" }, ...LEDGER_TYPES.map((t) => ({ value: t, label: titleCase(t) }))]} />
        <Button icon={<FiDownload />} onClick={() => exportCsv("ledger.csv", (ledger.data?.items ?? []).map((e) => ({ date: e.createdAt, store: e.vendor?.storeName, type: e.type, amount: e.amount / 100, availableAt: e.availableAt, note: e.note })))}>Export</Button>
        <Button type="primary" icon={<FiSliders />} onClick={() => { setAdjusting(true); form.setFieldsValue({ vendorId, direction: "credit" }); }}>Adjustment</Button>
      </div>
      {vendorId && balance.data && <div className="metric-grid" style={{ marginBottom: 14 }}><div className="metric"><span>Available</span><strong>{money(balance.data.available)}</strong></div><div className="metric"><span>On hold</span><strong>{money(balance.data.onHold)}</strong><small>{balance.data.holdDays}-day return window</small></div><div className="metric"><span>Total</span><strong>{money(balance.data.total)}</strong></div></div>}
      <QueryView query={ledger} label="ledger"><Table rowKey="id" columns={ledgerColumns(true)} dataSource={ledger.data?.items} loading={ledger.isFetching} scroll={{ x: 900 }} pagination={{ current: page, pageSize: 15, total: ledger.data?.total, showSizeChanger: false, onChange: setPage }} /></QueryView>
      <Modal open={adjusting} title="Manual adjustment" okText="Record adjustment" confirmLoading={adjust.isPending} onCancel={() => setAdjusting(false)} onOk={() => form.submit()} forceRender>
        <p className="modal-copy">Corrections are permanent ledger entries. The seller sees the reason in their ledger.</p>
        <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => adjust.mutate(v)}>
          <Form.Item name="vendorId" label="Store" rules={[{ required: true, message: "Choose a store" }]}><VendorPicker status="" /></Form.Item>
          <Form.Item name="direction" label="Type"><Radio.Group optionType="button" options={[{ value: "credit", label: "Credit store (+)" }, { value: "debit", label: "Debit store (−)" }]} /></Form.Item>
          <Form.Item name="amount" label="Amount (₹)" rules={[{ required: true }]}><InputNumber min={0.01} precision={2} style={{ width: "100%" }} /></Form.Item>
          <Form.Item name="note" label="Reason" rules={[{ required: true, min: 5, max: 300 }]}><Input.TextArea rows={3} maxLength={300} showCount /></Form.Item>
        </Form>
      </Modal>
    </>
  );
}

function Refunds() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["orders", "refund_failed"], queryFn: () => adminApi.orders.list({ attention: "refund_failed", limit: 50 }) });
  const retry = useMutation({ mutationFn: adminApi.orders.retryRefund, onSuccess: () => { message.success("Refund sent to the payment gateway again"); client.invalidateQueries({ queryKey: ["orders"] }); client.invalidateQueries({ queryKey: ["finance-summary"] }); }, onError: (e) => message.error(getAuthError(e)) });
  const rows = (query.data?.items ?? []).flatMap((o: Order) => o.vendorOrders.filter((v) => v.refundStatus === "failed").map((v) => ({ order: o, part: v })));
  return (
    <>
      <p className="tab-intro">Refunds the payment gateway rejected. Retrying sends the same refund again; customers are refunded to their original payment method.</p>
      <QueryView query={query} label="refunds">
        <Table rowKey={(r) => r.part.id} dataSource={rows} pagination={false} scroll={{ x: 760 }} locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No failed refunds. 🎉" /> }} columns={[
          { title: "Order", render: (_: unknown, r) => <Link to={`/orders?id=${r.order.id}`}><strong>{r.order.orderNumber}</strong></Link> },
          { title: "Store", render: (_: unknown, r) => r.part.vendor?.storeName ?? "Seller" },
          { title: "Customer", render: (_: unknown, r) => r.order.contactEmail },
          { title: "Amount", align: "right" as const, render: (_: unknown, r) => <strong>{money(r.part.refundAmount || r.part.total)}</strong> },
          { title: "Part status", render: (_: unknown, r) => <StatusTag value={r.part.status} /> },
          { title: "", render: (_: unknown, r) => <Button size="small" type="primary" icon={<FiRefreshCcw />} loading={retry.isPending && retry.variables === r.part.id} onClick={() => retry.mutate(r.part.id)}>Retry refund</Button> },
        ]} />
      </QueryView>
    </>
  );
}

export default function Finance() {
  const [params, setParams] = useSearchParams();
  const vendorId = params.get("vendor") || undefined;
  const tab = params.get("tab") || (vendorId ? "ledger" : "overview");
  const [payTo, setPayTo] = useState<string | undefined | null>(null);
  const update = (changes: Record<string, string | undefined>) => { Object.entries(changes).forEach(([k, v]) => (v ? params.set(k, v) : params.delete(k))); setParams(params, { replace: true }); };
  const setVendorId = (v?: string) => update({ vendor: v });
  return (
    <div className="modern-page">
      <PageHero kicker="Money operations" title="Finance & payouts" description="Revenue, what sellers are owed, payouts, corrections and refunds. Every money action here is recorded in the audit log." />
      <MfaNotice action="open finance" />
      <article className="panel directory-panel">
        <Tabs activeKey={tab} onChange={(t) => update({ tab: t })} items={[
          { key: "overview", label: "Overview", children: <Overview /> },
          { key: "profit", label: "Profit & expenses", children: <ProfitExpenses /> },
          { key: "balances", label: "Seller balances", children: <Balances onPay={(id) => setPayTo(id)} /> },
          { key: "payouts", label: "Payouts", children: <Payouts vendorId={vendorId} setVendorId={setVendorId} onCreate={() => setPayTo(vendorId)} /> },
          { key: "ledger", label: "Ledger", children: <Ledger vendorId={vendorId} setVendorId={setVendorId} /> },
          { key: "refunds", label: "Refunds", children: <Refunds /> },
          { key: "tax", label: "GST & TCS/TDS", children: <TaxPanel scope="admin" /> },
          { key: "route", label: "Razorpay Route", children: <AdminRoutePanel /> },
        ]} />
      </article>
      <CreatePayoutModal open={payTo !== null} vendorId={payTo ?? undefined} onClose={() => setPayTo(null)} />
    </div>
  );
}

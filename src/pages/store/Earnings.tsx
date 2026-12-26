import { VendorRoutePanel } from "../../components/RoutePanels";
import TaxPanel from "../../components/TaxPanel";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Form, Input, InputNumber, Modal, Select, Skeleton, Space, Table, Tabs, Tooltip, message } from "../../ui";
import { FiArrowDownCircle, FiClock, FiDollarSign, FiDownload } from "react-icons/fi";
import dayjs from "dayjs";
import { LEDGER_TYPES, dateLabel, exportCsv, money, titleCase, vendorPortalApi, type LedgerEntry, type LedgerType, type Payout } from "../../api/admin";
import { ledgerColumns } from "../../components/ledgerColumns";
import { getAuthError } from "../../api/auth";
import { MfaNotice, PageHero, QueryView, StatusTag } from "../../components/ui";
import { toPaise, useCan } from "../../components/roles";
import type { RootState } from "../../types/auth";

const TABS = ["payouts", "ledger", "tax"] as const;
const PAYOUT_HINT: Partial<Record<Payout["status"], string>> = {
  pending: "Waiting to be sent (finance may need to approve it)",
  processing: "On its way to your bank",
  failed: "The bank returned it: the amount is back in your balance",
  cancelled: "Cancelled: the amount is back in your balance",
};

export default function Earnings() {
  const client = useQueryClient(); const [form] = Form.useForm<{ amount?: number; note?: string }>(); const canPayout = useCan("store.payouts");
  const mfa = useSelector((s: RootState) => s.auth_slice.value.mfaEnabled);
  const [params, setParams] = useSearchParams();
  const tab = (TABS as readonly string[]).includes(params.get("tab") ?? "") ? params.get("tab")! : "payouts";
  const [open, setOpen] = useState(false); const [payoutPage, setPayoutPage] = useState(1); const [ledgerPage, setLedgerPage] = useState(1); const [type, setType] = useState<string>("all");
  const [exporting, setExporting] = useState(false);
  const balance = useQuery({ queryKey: ["vendor-balance"], queryFn: vendorPortalApi.balance });
  const store = useQuery({ queryKey: ["my-store"], queryFn: vendorPortalApi.myApplication, enabled: canPayout });
  const payouts = useQuery({ queryKey: ["vendor-payouts", payoutPage], queryFn: () => vendorPortalApi.payouts({ page: payoutPage, limit: 10 }), placeholderData: (old) => old });
  const ledgerParams = { page: ledgerPage, limit: 15, ...(type !== "all" ? { type } : {}) };
  const ledger = useQuery({ queryKey: ["vendor-ledger", ledgerParams], queryFn: () => vendorPortalApi.ledger(ledgerParams), placeholderData: (old) => old });
  const request = useMutation({
    mutationFn: (v: { amount?: number; note?: string }) => vendorPortalApi.requestPayout({ amount: toPaise(v.amount), note: v.note?.trim() || undefined }),
    onSuccess: (p) => { message.success(`Payout of ${money(p.amount)} requested`); setOpen(false); form.resetFields(); ["vendor-balance", "vendor-payouts", "vendor-ledger"].forEach((k) => client.invalidateQueries({ queryKey: [k] })); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const b = balance.data; const s = store.data;
  const min = b?.payoutMinAmount ?? 0;
  const pausedUntil = s?.bankAccountUpdatedAt ? dayjs(s.bankAccountUpdatedAt).add(48, "hour") : null;
  // Why a payout can't be requested right now (the API checks the same things).
  const blocker = !canPayout ? "Only the store owner can request payouts."
    : s && s.status !== "approved" ? "Payouts are made to live stores only."
    : s && !s.bankAccountLast4 ? "Add a bank account first."
    : !mfa ? "Turn on two-factor sign-in first."
    : pausedUntil?.isAfter(dayjs()) ? `Paused after the bank account change, until ${dateLabel(pausedUntil.toISOString(), true)}.`
    : b?.openPayout ? "A payout is already on its way. You can request the next one when it completes."
    : b && b.available < Math.max(min, 1) ? (b.available > 0 ? `The minimum payout is ${money(min)}. You have ${money(b.available)} available.` : "Nothing is available to withdraw yet.")
    : null;
  const stats = b ? [
    ["Available to withdraw", money(b.available), FiDollarSign, min ? `Minimum payout ${money(min)}` : "Ready to transfer"],
    ["On hold", money(b.onHold), FiClock, `Released ${b.holdDays} days after delivery`],
    ["Total balance", money(b.total), FiArrowDownCircle, "Available + on hold"],
  ] as const : [];
  const exportAll = async () => {
    setExporting(true);
    try {
      const rows: LedgerEntry[] = [];
      for (let page = 1; page <= 50; page++) {
        const r = await vendorPortalApi.ledger({ page, limit: 100, ...(type !== "all" ? { type } : {}) });
        rows.push(...r.items);
        if (rows.length >= r.total || !r.items.length) break;
      }
      exportCsv(`ledger${type !== "all" ? `-${type}` : ""}-${dayjs().format("YYYY-MM-DD")}.csv`, rows.map((e) => ({ date: e.createdAt, type: titleCase(e.type), note: e.note ?? "", amount: e.amount / 100, availableAt: e.availableAt })));
      message.success(`${rows.length} entries exported`);
    } catch (e) { message.error(getAuthError(e)); } finally { setExporting(false); }
  };
  const payoutColumns = [
    { title: "Requested", render: (_: unknown, p: Payout) => dateLabel(p.createdAt, true) },
    { title: "Amount", render: (_: unknown, p: Payout) => <strong>{money(p.amount)}</strong> },
    { title: "Method", render: (_: unknown, p: Payout) => (p.mode === "razorpayx" ? "Automatic bank transfer" : "Manual transfer") },
    { title: "Reference", render: (_: unknown, p: Payout) => p.status === "paid" ? <span className="mono">{p.reference || "—"}</span> : p.failureReason || "—" },
    { title: "Status", render: (_: unknown, p: Payout) => <span><StatusTag value={p.status} />{PAYOUT_HINT[p.status] && <><br /><small className="modal-copy">{PAYOUT_HINT[p.status]}</small></>}{p.paidAt && <><br /><small className="modal-copy">Paid {dateLabel(p.paidAt, true)}</small></>}</span> },
  ];

  return (
    <div className="modern-page">
      <PageHero kicker="Seller Hub" title="Earnings & payouts" description={b ? `Earnings from delivered orders become available after a ${b.holdDays}-day hold for returns.` : "Your earnings, holds and bank transfers."}>
        <Tooltip title={blocker ?? undefined}><Button type="primary" icon={<FiDollarSign />} disabled={Boolean(blocker) || !b} onClick={() => setOpen(true)}>Request payout</Button></Tooltip>
      </PageHero>
      {canPayout && <MfaNotice action="withdraw your earnings" />}
      {canPayout && blocker && blocker !== "Turn on two-factor sign-in first." && b && <Alert className="page-alert" type="info" showIcon message="Payouts" description={<span>{blocker}{s && !s.bankAccountLast4 && <> <Link to="/store/profile">Add it in Store profile</Link>.</>}</span>} />}
      <VendorRoutePanel />
      {balance.isLoading ? <Skeleton active /> : <section className="stat-grid">{stats.map(([label, value, Icon, hint]) => <article className="stat-card" key={label}><div className="stat-icon"><Icon /></div><div><span>{label}</span><h3>{value}</h3><span className="stat-hint">{hint}</span></div></article>)}</section>}
      <article className="panel directory-panel">
        <Tabs activeKey={tab} onChange={(k) => setParams((p) => { const n = new URLSearchParams(p); if (k === "payouts") n.delete("tab"); else n.set("tab", k); return n; }, { replace: true })} items={[
          { key: "payouts", label: "Payouts", children: <QueryView query={payouts} label="payouts"><Table rowKey="id" columns={payoutColumns} dataSource={payouts.data?.items} loading={payouts.isFetching} scroll={{ x: 760 }} locale={{ emptyText: "No payouts yet. When money is available, request one here." }} pagination={{ current: payoutPage, pageSize: 10, total: payouts.data?.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPayoutPage }} /></QueryView> },
          { key: "ledger", label: "Ledger", children: <>
            <p className="modal-copy" style={{ marginTop: 0 }}>Every amount added to or taken from your balance: sales, returns, payouts, taxes withheld, advertising and adjustments.</p>
            <div className="table-toolbar wrap"><Select value={type} onChange={(v: string) => { setType(v); setLedgerPage(1); }} style={{ minWidth: 200 }} aria-label="Entry type" options={[{ value: "all", label: "All entries" }, ...LEDGER_TYPES.map((t: LedgerType) => ({ value: t, label: titleCase(t) }))]} />
              <Button icon={<FiDownload />} loading={exporting} disabled={!ledger.data?.total} onClick={() => void exportAll()}>Export CSV{ledger.data?.total ? ` (${ledger.data.total})` : ""}</Button></div>
            <QueryView query={ledger} label="ledger"><Table rowKey="id" columns={ledgerColumns()} dataSource={ledger.data?.items} loading={ledger.isFetching} scroll={{ x: 800 }} pagination={{ current: ledgerPage, pageSize: 15, total: ledger.data?.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setLedgerPage }} /></QueryView>
          </> },
          { key: "tax", label: "Tax & invoices", children: <TaxPanel scope="vendor" /> },
        ]} />
      </article>
      <Modal open={open} title="Request a payout" okText="Request payout" confirmLoading={request.isPending} onCancel={() => setOpen(false)} onOk={() => form.submit()} forceRender>
        <p className="modal-copy">Available now: <strong>{money(b?.available)}</strong>{min ? <> · minimum {money(min)}</> : null}. It goes to the bank account ending <strong>{s?.bankAccountLast4 ?? "—"}</strong>.</p>
        <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => request.mutate(v)}>
          <Form.Item name="amount" label="Amount (₹)" extra="Empty: everything available." rules={[{ validator: async (_, v?: number) => { if (v === undefined || v === null) return; const p = Math.round(v * 100); if (p < min) throw new Error(`At least ${money(min)}`); if (p > (b?.available ?? 0)) throw new Error(`At most ${money(b?.available)}`); } }]}>
            <InputNumber min={0} max={(b?.available ?? 0) / 100} precision={2} style={{ width: "100%" }} placeholder={((b?.available ?? 0) / 100).toFixed(2)} />
          </Form.Item>
          <Space wrap style={{ marginTop: -8, marginBottom: 12 }}>
            {[0.25, 0.5, 1].map((f) => { const p = Math.floor((b?.available ?? 0) * f); return p >= min && p > 0 && <Button key={f} size="small" onClick={() => form.setFieldValue("amount", p / 100)}>{f === 1 ? "All" : `${f * 100}%`} · {money(p)}</Button>; })}
          </Space>
          <Form.Item name="note" label="Note (optional)"><Input.TextArea rows={2} maxLength={500} showCount /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

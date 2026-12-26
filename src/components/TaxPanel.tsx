import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Empty, Space, Table, Tag, message } from "../ui";
import dayjs, { type Dayjs } from "dayjs";
import { FiDownload, FiFileText } from "react-icons/fi";
import { exportCsv, money } from "../api/admin";
import { getAuthError } from "../api/auth";
import { taxApi, type GstRow } from "../api/commerce";
import { QueryView } from "./ui";

const rupees = (paise: number) => (paise / 100).toFixed(2);

/**
 * Monthly tax view. Admin: TCS/TDS withheld per seller (for GSTR-8 and the TDS return) and every
 * seller's GST invoices. Seller: what was withheld from them (claimable credit) and their own invoices (GSTR-1).
 */
export default function TaxPanel({ scope }: { scope: "admin" | "vendor" }) {
  const [month, setMonth] = useState<Dayjs>(dayjs().startOf("month"));
  const from = month.startOf("month").format("YYYY-MM-DD"); const to = month.add(1, "month").startOf("month").format("YYYY-MM-DD");
  const withholding = useQuery({ queryKey: ["withholding", scope, from], queryFn: () => (scope === "admin" ? taxApi.adminWithholding(from, to) : taxApi.vendorWithholding(from, to)) });
  const register = useQuery({ queryKey: ["gst-register", scope, from], queryFn: () => (scope === "admin" ? taxApi.adminRegister(from, to) : taxApi.vendorRegister(from, to)) });
  const backfill = useMutation({ mutationFn: taxApi.issueMissing, onSuccess: (r) => { message.success(`${r.issued} invoice${r.issued === 1 ? "" : "s"} issued`); void register.refetch(); }, onError: (e) => message.error(getAuthError(e)) });
  const w = withholding.data; const rows = register.data ?? [];
  const label = month.format("MMM-YYYY");

  const exportRegister = () => exportCsv(`gst-register-${label}.csv`, rows.map((r) => ({
    type: r.kind === "invoice" ? "Invoice" : "Credit note", number: r.number, date: dayjs(r.issuedAt).format("DD-MM-YYYY"), ...(scope === "admin" ? { seller: r.seller, seller_gstin: r.sellerGstin ?? "" } : {}),
    place_of_supply: r.buyerState, supply: r.interState ? "Inter-state" : "Intra-state", against_invoice: r.originalInvoiceNumber ?? "", order: r.orderNumber,
    taxable: rupees(r.taxable), cgst: rupees(r.cgst), sgst: rupees(r.sgst), igst: rupees(r.igst), shipping: rupees(r.shipping), total: rupees(r.total),
  })));
  const exportWithholding = () => w && exportCsv(`tcs-tds-${label}.csv`, w.sellers.map((s) => ({ seller: s.storeName, gstin: s.gstin ?? "", orders: s.orders, tcs: rupees(s.tcs), tds: rupees(s.tds) })));

  return <Space orientation="vertical" size="large" style={{ width: "100%" }}>
    <Space wrap>
      <DatePicker picker="month" value={month} onChange={(m) => m && setMonth(m)} allowClear={false} disabledDate={(d) => d.isAfter(dayjs(), "month")} />
      <Button icon={<FiDownload />} disabled={!rows.length} onClick={exportRegister}>GST register (CSV)</Button>
      {scope === "admin" && <Button icon={<FiDownload />} disabled={!w?.sellers.length} onClick={exportWithholding}>TCS / TDS by seller (CSV)</Button>}
      {scope === "admin" && <Button icon={<FiFileText />} loading={backfill.isPending} onClick={() => backfill.mutate()}>Issue missing invoices</Button>}
    </Space>

    <QueryView query={withholding} label="tax withheld">
      <section className="stat-grid">
        <article className="stat-card"><div><span>GST TCS {scope === "admin" ? "collected" : "withheld from you"}</span><h3>{money(w?.totals.tcs)}</h3></div></article>
        <article className="stat-card"><div><span>TDS (194-O) {scope === "admin" ? "deducted" : "deducted from you"}</span><h3>{money(w?.totals.tds)}</h3></div></article>
        <article className="stat-card"><div><span>Invoices issued</span><h3>{rows.filter((r) => r.kind === "invoice").length}</h3></div></article>
        <article className="stat-card"><div><span>Credit notes</span><h3>{rows.filter((r) => r.kind === "credit_note").length}</h3></div></article>
      </section>
      {scope === "vendor" && <Alert type="info" showIcon message="This tax is not lost" description="The marketplace deposits TCS and TDS in your name. Claim TCS in your GST return (it appears in your electronic cash ledger after GSTR-8 is filed) and TDS in your income-tax return (Form 26AS)." />}
      {scope === "admin" && <Table size="small" rowKey="vendorId" pagination={{ pageSize: 10 }} dataSource={w?.sellers} locale={{ emptyText: <Empty description="Nothing withheld this month" /> }} scroll={{ x: 600 }} columns={[
        { title: "Seller", dataIndex: "storeName" }, { title: "GSTIN", render: (_: unknown, s) => s.gstin ?? <Tag color="orange">Missing</Tag> },
        { title: "Orders", dataIndex: "orders" }, { title: "TCS", align: "right" as const, render: (_: unknown, s) => money(s.tcs) }, { title: "TDS", align: "right" as const, render: (_: unknown, s) => money(s.tds) },
      ]} />}
    </QueryView>

    <QueryView query={register} label="GST register">
      <Table<GstRow> size="small" rowKey="number" pagination={{ pageSize: 15 }} dataSource={rows} scroll={{ x: 900 }} locale={{ emptyText: <Empty description="No invoices this month" /> }} columns={[
        { title: "Document", render: (_, r) => <span><Tag color={r.kind === "invoice" ? "blue" : "volcano"}>{r.kind === "invoice" ? "Invoice" : "Credit note"}</Tag>{r.number}</span> },
        { title: "Date", render: (_, r) => dayjs(r.issuedAt).format("DD MMM") },
        ...(scope === "admin" ? [{ title: "Seller", render: (_: unknown, r: GstRow) => r.seller }] : []),
        { title: "Place of supply", render: (_, r) => r.buyerState },
        { title: "Taxable", align: "right", render: (_, r) => money(r.taxable) },
        { title: "GST", align: "right", render: (_, r) => money(r.tax) },
        { title: "Total", align: "right", render: (_, r) => <strong>{money(r.total)}</strong> },
      ]} />
    </QueryView>
  </Space>;
}

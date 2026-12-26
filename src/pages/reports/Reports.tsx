import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Empty, Segmented, Select, Space, Table, Tag } from "../../ui";
import dayjs, { type Dayjs } from "dayjs";
import { FiDownload, FiFileText, FiShoppingCart } from "react-icons/fi";
import { dateLabel, money } from "../../api/admin";
import { marketplaceApi } from "../../api/marketplace";
import { reportsApi, systemApi, type AbandonedCart } from "../../api/operations";
import { PageHero, QueryView } from "../../components/ui";
import { useCan, useIsVendor } from "../../components/roles";

/** Built when the page opens (not when the app loads), so "Today" is today even after midnight. */
const presets = (): { label: string; value: [Dayjs, Dayjs] }[] => {
  const now = dayjs();
  const fyStart = now.month() >= 3 ? now.month(3).startOf("month") : now.subtract(1, "year").month(3).startOf("month");
  return [
    { label: "Today", value: [now.startOf("day"), now] },
    { label: "Last 7 days", value: [now.subtract(6, "day").startOf("day"), now] },
    { label: "This month", value: [now.startOf("month"), now] },
    { label: "Last month", value: [now.subtract(1, "month").startOf("month"), now.subtract(1, "month").endOf("month")] },
    { label: "Last quarter (3 months)", value: [now.subtract(3, "month").startOf("month"), now.subtract(1, "month").endOf("month")] },
    { label: "This financial year", value: [fyStart, now] },
    { label: "Last financial year", value: [fyStart.subtract(1, "year"), fyStart.subtract(1, "day")] },
  ];
};
/** What each file contains (keys from the API's report list). */
const ABOUT: Record<string, string> = {
  orders: "One row per seller package: payment, status, discounts, tax, shipping, commission and earning.",
  "order-items": "Every product line with quantity, price, discount, GST and commission: for GST filing.",
  vendors: "Sellers with status, contact, GSTIN and commission.",
  customers: "Customer accounts with sign-up date and order totals.",
  products: "Every product and variant with SKU, price, MRP and stock.",
  inventory: "Stock on hand and its value at your prices.",
  "stock-movements": "Every stock change: sales, returns, edits and adjustments.",
  returns: "Returns, refunds and replacements with who was responsible.",
  ledger: "Every amount added to or taken from the balance.",
  payouts: "Bank transfers with reference numbers.",
  payments: "Online payments received through the payment gateway.",
  cod: "Cash collected on delivery.",
  commission: "Commission earned per seller.",
  newsletter: "Newsletter subscribers.",
};

/** CSV downloads (open in Excel or Google Sheets) for any period, plus carts customers left behind. */
export default function Reports() {
  const vendor = useIsVendor(); const canSeeCarts = useCan("customers.view", "analytics.view");
  const [tab, setTab] = useState<"downloads" | "carts">("downloads");
  return <div className="modern-page">
    <PageHero kicker={vendor ? "Seller Hub" : "Administration"} title="Reports" description="Download any report for a date range as a spreadsheet (CSV opens in Excel and Google Sheets). Amounts are in rupees." />
    {!vendor && canSeeCarts && <div className="table-toolbar wrap"><Segmented value={tab} onChange={(v) => setTab(v as "downloads" | "carts")} options={[{ value: "downloads", label: "Downloads" }, { value: "carts", label: "Abandoned carts" }]} /></div>}
    {tab === "downloads" ? <Downloads vendor={vendor} /> : <AbandonedCarts />}
  </div>;
}

function Downloads({ vendor }: { vendor: boolean }) {
  const [list] = useState(presets);
  const [range, setRange] = useState<[Dayjs, Dayjs]>(list[2]!.value);
  const days = range[1].startOf("day").diff(range[0].startOf("day"), "day") + 1;
  const [vendorId, setVendorId] = useState<string | undefined>();
  const reports = useQuery({ queryKey: ["reports", vendor], queryFn: () => reportsApi.list(vendor) });
  const sellers = useQuery({ queryKey: ["report-sellers"], queryFn: () => marketplaceApi.vendors({ limit: 100, status: "approved" }), enabled: !vendor });
  const params = { from: range[0].startOf("day").toISOString(), to: range[1].add(1, "day").startOf("day").toISOString(), vendorId };
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap">
      <DatePicker.RangePicker value={range} allowClear={false} presets={list} disabledDate={(d) => d.isAfter(dayjs(), "day")} onChange={(v) => v?.[0] && v[1] && setRange([v[0], v[1]])} />
      <Space wrap size={4}>{list.slice(0, 4).map((p) => <Button key={p.label} size="small" type={p.value[0].isSame(range[0], "day") && p.value[1].isSame(range[1], "day") ? "primary" : "default"} onClick={() => setRange(p.value)}>{p.label}</Button>)}</Space>
      <small className="modal-copy">{range[0].format("D MMM YYYY")} – {range[1].format("D MMM YYYY")} ({days} day{days === 1 ? "" : "s"})</small>
      {!vendor && <Select allowClear showSearch optionFilterProp="label" style={{ minWidth: 220 }} placeholder="All sellers" value={vendorId} onChange={setVendorId} loading={sellers.isLoading}
        options={(sellers.data?.items ?? []).map((v) => ({ value: v.id, label: v.storeName }))} />}
    </div>
    <Alert className="catalog-explainer" type="info" showIcon message="Up to 50,000 rows per file" description="Text that a spreadsheet would treat as a formula is prefixed with an apostrophe, so files are safe to open. Every download is recorded in the audit log." />
    <QueryView query={reports} label="reports">
      <Table rowKey="key" dataSource={reports.data ?? []} pagination={false} locale={{ emptyText: <Empty description="No reports for your role" /> }} columns={[
        { title: "Report", render: (_: unknown, r: { key: string; label: string }) => <Space align="start"><FiFileText style={{ marginTop: 3 }} /><span><strong>{r.label}</strong>{ABOUT[r.key] && <><br /><small className="modal-copy">{ABOUT[r.key]}</small></>}</span></Space> },
        { title: "", align: "right" as const, render: (_: unknown, r: { key: string; label: string }) => <Button icon={<FiDownload />} href={reportsApi.url(vendor, r.key, params)} download>Download CSV</Button> },
      ]} />
    </QueryView>
  </article>;
}

function AbandonedCarts() {
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["abandoned-carts", page], queryFn: () => systemApi.abandoned({ page, limit: 20 }), placeholderData: (o) => o });
  const total = (q.data?.items ?? []).reduce((s, c) => s + c.value, 0);
  return <article className="panel directory-panel">
    <Alert className="catalog-explainer" type="info" showIcon icon={<FiShoppingCart />} message={`${q.data?.total ?? 0} customers have items waiting in their cart (${money(total)} on this page)`} description="Signed-in customers who added items and left for over an hour. One reminder email goes out automatically after 24 hours (at most once every few days)." />
    <QueryView query={q} label="abandoned carts">
      <Table rowKey="userId" dataSource={q.data?.items ?? []} loading={q.isFetching} locale={{ emptyText: <Empty description="No abandoned carts" /> }}
        pagination={{ current: page, pageSize: 20, total: q.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
          { title: "Customer", render: (_: unknown, c: AbandonedCart) => <span><strong>{c.name || "—"}</strong><br /><small className="modal-copy">{c.email}</small></span> },
          { title: "Items", render: (_: unknown, c: AbandonedCart) => `${c.items} products · ${c.units} units` },
          { title: "Cart value", align: "right" as const, render: (_: unknown, c: AbandonedCart) => <strong>{money(c.value)}</strong> },
          { title: "Last activity", render: (_: unknown, c: AbandonedCart) => dateLabel(c.lastActivity, true) },
          { title: "Reminder", render: (_: unknown, c: AbandonedCart) => c.remindedAt ? <Tag color="blue">Sent {dateLabel(c.remindedAt)}</Tag> : <Tag>Not yet</Tag> },
        ]} />
    </QueryView>
  </article>;
}

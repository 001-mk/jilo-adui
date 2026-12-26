import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { fetchAll } from "../../helper/csv";
import { Button, DatePicker, Dropdown, Input, Segmented, Select, Table, Tag, Tooltip, message } from "../../ui";
import type { Dayjs } from "dayjs";
import { FiAlertTriangle, FiCalendar, FiCopy, FiCreditCard, FiDownload, FiMail, FiMoreHorizontal, FiSearch, FiShoppingBag, FiTrendingUp, FiX } from "react-icons/fi";
import { adminApi, dateLabel, exportCsv, money, titleCase, vendorApi, type Order, type VendorOrderStatus, type VendorOrderView } from "../../api/admin";
import { PageHero, QueryView, StatusTag } from "../../components/ui";
import { getAuthError } from "../../api/auth";
import { useIsVendor } from "../../components/roles";
import VendorPicker from "../../components/VendorPicker";
import AdminOrderDrawer from "./AdminOrderDrawer";
import VendorOrderDrawer from "./VendorOrderDrawer";
import { ageLabel, hasCustomization, isOverdue } from "./orderStatus";

type Attention = "stale" | "refund_failed" | "risk" | "held";
const ADMIN_TABS = [
  { key: "all", label: "All orders", hint: "Every checkout" },
  { key: "placed", label: "New", hint: "Paid or COD, not yet moving" },
  { key: "in_progress", label: "In progress", hint: "Being packed or shipped" },
  { key: "completed", label: "Completed", hint: "Delivered" },
  { key: "pending_payment", label: "Awaiting payment", hint: "Expire if unpaid" },
  { key: "cancelled", label: "Cancelled", hint: "Fully cancelled" },
] as const;
const SELLER_TABS: { key: "all" | VendorOrderStatus; label: string; hint: string }[] = [
  { key: "pending", label: "New", hint: "Confirm these first" },
  { key: "confirmed", label: "Confirmed", hint: "Pack and book a courier" },
  { key: "processing", label: "Packing", hint: "Ready to hand over" },
  { key: "shipped", label: "Shipped", hint: "On the way" },
  { key: "delivered", label: "Delivered", hint: "Earnings on hold, then payable" },
  { key: "cancelled", label: "Cancelled", hint: "Refunded if paid" },
  { key: "all", label: "All", hint: "Every order" },
];
const copy = (text: string) => navigator.clipboard.writeText(text).then(() => message.success("Copied"));

function AdminOrders({ open, setOpen }: { open: string | null; setOpen: (id: string | null) => void }) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(""); const term = useDeferredValue(search);
  const [status, setStatus] = useState<string>("all"); const [payment, setPayment] = useState("all"); const [method, setMethod] = useState("all");
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null); const [sort, setSort] = useState("newest"); const [page, setPage] = useState(1);
  const vendorId = params.get("vendor") || undefined;
  const attention = (params.get("attention") as Attention) || undefined;
  const setParam = (key: string, value?: string) => { if (value) params.set(key, value); else params.delete(key); setParams(params, { replace: true }); setPage(1); };

  const stats = useQuery({ queryKey: ["order-stats"], queryFn: adminApi.orders.stats, refetchInterval: 60_000 });
  const query_ = {
    page, limit: 15, sort,
    ...(status !== "all" ? { status } : {}), ...(term ? { search: term } : {}), ...(payment !== "all" ? { paymentStatus: payment } : {}), ...(method !== "all" ? { paymentMethod: method } : {}),
    ...(range?.[0] ? { from: range[0].startOf("day").toISOString() } : {}), ...(range?.[1] ? { to: range[1].endOf("day").toISOString() } : {}),
    ...(vendorId ? { vendorId } : {}), ...(attention ? { attention } : {}),
  };
  const query = useQuery({ queryKey: ["orders", "admin", query_], queryFn: () => adminApi.orders.list(query_), placeholderData: (old) => old });
  const [exporting, setExporting] = useState(false);
  /** Every order matching the filters, not only this page. */
  const exportAll = async () => {
    setExporting(true);
    try {
      const { page: _p, limit: _l, ...filters } = query_;
      const all = await fetchAll((page, limit) => adminApi.orders.list({ ...filters, page, limit }));
      if (!all.length) { message.info("No orders match these filters"); return; }
      exportCsv(`orders-${new Date().toISOString().slice(0, 10)}.csv`, all.map((o) => ({ order: o.orderNumber, placed: o.placedAt ?? o.createdAt, customer: o.shippingAddress?.fullName, email: o.contactEmail, city: o.shippingAddress?.city, pincode: o.shippingAddress?.postalCode, sellers: o.vendorOrders.map((v) => v.vendor?.storeName).join(" | "), method: o.paymentMethod, payment: o.paymentStatus, coupon: o.couponCode, subtotal: o.subtotal / 100, discount: o.discountTotal / 100, shipping: o.shippingTotal / 100, total: o.grandTotal / 100, status: o.status })));
      message.success(`${all.length} orders exported`);
    } catch (e) { message.error(getAuthError(e)); } finally { setExporting(false); }
  };
  const s = stats.data;
  const mix = s ? { cod: s.paymentMix30Days.cod ?? 0, online: s.paymentMix30Days.razorpay ?? 0 } : null;
  const mixTotal = mix ? mix.cod + mix.online : 0;

  const columns = [
    { title: "Order", render: (_: unknown, o: Order) => <span><strong>{o.orderNumber}</strong>{(o.riskScore ?? 0) >= 40 && !o.riskReviewedAt && <Tag color={(o.riskScore ?? 0) >= 70 ? "red" : "orange"} style={{ marginLeft: 6 }}>Risk {o.riskScore}</Tag>}<br /><small className="modal-copy">{o.vendorOrders.length} seller{o.vendorOrders.length === 1 ? "" : "s"}{o.couponCode ? ` · ${o.couponCode}` : ""}</small></span> },
    { title: "Customer", render: (_: unknown, o: Order) => <span>{o.shippingAddress?.fullName ?? "—"}<br /><small className="modal-copy">{o.contactEmail}</small></span> },
    { title: "Sellers", render: (_: unknown, o: Order) => <span>{o.vendorOrders.slice(0, 2).map((v) => <Tag key={v.id} color={isOverdue(v.status, v.createdAt) ? "red" : undefined}>{v.vendor?.storeName ?? "Seller"}</Tag>)}{o.vendorOrders.length > 2 && <Tag>+{o.vendorOrders.length - 2}</Tag>}</span> },
    { title: "Placed", width: 140, render: (_: unknown, o: Order) => <Tooltip title={dateLabel(o.placedAt ?? o.createdAt, true)}><span>{dateLabel(o.placedAt ?? o.createdAt)}<br /><small className="modal-copy">{ageLabel(o.placedAt ?? o.createdAt)}</small></span></Tooltip> },
    { title: "Payment", render: (_: unknown, o: Order) => <span><Tag>{o.paymentMethod === "cod" ? "COD" : "Online"}</Tag><StatusTag value={o.paymentStatus} /></span> },
    { title: "Total", align: "right" as const, render: (_: unknown, o: Order) => <strong>{money(o.grandTotal)}</strong> },
    {
      title: "Delivered", width: 120, render: (_: unknown, o: Order) => {
        const live = o.vendorOrders.filter((v) => v.status !== "cancelled"); const done = live.filter((v) => v.status === "delivered").length;
        return live.length ? <Tooltip title={`${done} of ${live.length} shipments delivered`}><span className="mini-progress"><span><i style={{ width: `${Math.round((done / live.length) * 100)}%` }} /></span>{done}/{live.length}</span></Tooltip> : "—";
      },
    },
    { title: "Status", width: 130, render: (_: unknown, o: Order) => <StatusTag value={o.status} /> },
    {
      title: "", width: 50, render: (_: unknown, o: Order) => (
        <span onClick={(e) => e.stopPropagation()}><Dropdown trigger={["click"]} menu={{ items: [
          { key: "open", label: "Open order", onClick: () => setOpen(o.id) },
          { key: "copy", icon: <FiCopy />, label: "Copy order number", onClick: () => copy(o.orderNumber) },
          { key: "email", icon: <FiMail />, label: "Email customer", onClick: () => window.open(`mailto:${o.contactEmail}?subject=${encodeURIComponent(`Your order ${o.orderNumber}`)}`) },
        ] }}><Button type="text" icon={<FiMoreHorizontal />} aria-label="Actions" /></Dropdown></span>
      ),
    },
  ];

  return (
    <>
      <PageHero kicker="Fulfilment" title="Orders" description="Every checkout, split by seller. Step in on slow shipments, cancellations and refunds.">
        <Button icon={<FiDownload />} loading={exporting} onClick={() => void exportAll()}>Export</Button>
      </PageHero>

      <section className="kpi-row">
        <article className="kpi"><FiShoppingBag /><span><small>Today</small><strong>{s ? money(s.today.gmv) : "—"}</strong><em>{s?.today.count ?? 0} orders</em></span></article>
        <article className="kpi"><FiTrendingUp /><span><small>Last 7 days</small><strong>{s ? money(s.last7Days.gmv) : "—"}</strong><em>{s ? `${s.last7Days.count} orders · avg ${money(s.last7Days.count ? Math.round(s.last7Days.gmv / s.last7Days.count) : 0)}` : ""}</em></span></article>
        <article className="kpi"><FiCreditCard /><span><small>Payment mix (30 days)</small><strong>{mixTotal ? `${Math.round((mix!.online / mixTotal) * 100)}% online` : "—"}</strong><em>{mix ? `${mix.online} online · ${mix.cod} cash on delivery` : ""}</em></span></article>
        <button type="button" className={`kpi kpi-alert ${attention ? "active" : ""} ${s && (s.attention.stale || s.attention.refundFailed) ? "has-work" : ""}`} onClick={() => setParam("attention", attention ? undefined : s?.attention.refundFailed ? "refund_failed" : "stale")}>
          <FiAlertTriangle /><span><small>Needs attention</small><strong>{s ? s.attention.stale + s.attention.refundFailed : "—"}</strong><em>{s ? `${s.attention.stale} waiting 48h+ · ${s.attention.refundFailed} failed refunds` : ""}</em></span>
        </button>
      </section>

      <section className="status-tabs six" role="tablist">
        {ADMIN_TABS.map((t) => {
          const n = s ? (t.key === "all" ? s.byStatus.total : s.byStatus[t.key]) : undefined;
          return <button key={t.key} type="button" role="tab" aria-selected={status === t.key} className={`status-tab ${status === t.key ? "active" : ""} ${t.key === "placed" && n ? "attention" : ""}`} onClick={() => { setStatus(t.key); setPage(1); }}><strong>{n ?? "—"}</strong><span>{t.label}</span><small>{t.hint}</small></button>;
        })}
      </section>

      <article className="panel directory-panel">
        <div className="table-toolbar wrap">
          <Input prefix={<FiSearch />} placeholder="Order number or customer email…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} allowClear />
          <DatePicker.RangePicker value={range} onChange={(v) => { setRange(v); setPage(1); }} suffixIcon={<FiCalendar />} allowEmpty={[true, true]} />
          <VendorPicker value={vendorId} onChange={(v) => setParam("vendor", v)} status="" allowClear placeholder="Any seller" />
          <Select value={payment} onChange={(v) => { setPayment(v); setPage(1); }} style={{ minWidth: 150 }} options={[{ value: "all", label: "Any payment" }, ...["pending", "paid", "failed", "refunded", "partially_refunded"].map((x) => ({ value: x, label: titleCase(x) }))]} />
          <Select value={method} onChange={(v) => { setMethod(v); setPage(1); }} style={{ minWidth: 140 }} options={[{ value: "all", label: "Any method" }, { value: "razorpay", label: "Online" }, { value: "cod", label: "Cash on delivery" }]} />
          <Select value={sort} onChange={(v) => { setSort(v); setPage(1); }} style={{ minWidth: 160 }} options={[{ value: "newest", label: "Newest first" }, { value: "oldest", label: "Oldest first" }, { value: "total_desc", label: "Highest value" }, { value: "total_asc", label: "Lowest value" }]} />
        </div>
        {<div className="filter-chips"><Segmented size="small" value={attention === "risk" || attention === "held" ? attention : "none"} onChange={(v) => setParam("attention", v === "none" ? undefined : String(v))} options={[{ value: "none", label: "All orders" }, { value: "risk", label: "Fraud check (risk 40+)" }, { value: "held", label: "On hold (risky COD)" }]} /></div>}
        {attention && attention !== "risk" && attention !== "held" && <div className="filter-chips"><Tag closable color="red" onClose={() => setParam("attention")} icon={<FiAlertTriangle />}>{attention === "stale" ? "Waiting on a seller for 48h+" : "Failed refunds"}</Tag><Button size="small" type="link" onClick={() => setParam("attention", attention === "stale" ? "refund_failed" : "stale")}>Show {attention === "stale" ? "failed refunds" : "slow shipments"} instead</Button></div>}
        <QueryView query={query} label="orders">
          <Table rowKey="id" rowClassName="clickable-row" columns={columns} dataSource={query.data?.items} loading={query.isFetching} scroll={{ x: 1150 }} onRow={(o) => ({ onClick: () => setOpen(o.id) })}
            locale={{ emptyText: attention ? "Nothing needs attention right now." : "No orders match these filters" }}
            pagination={{ current: page, pageSize: 15, total: query.data?.total, showSizeChanger: false, onChange: setPage, showTotal: (t) => `${t} orders` }} />
        </QueryView>
      </article>
      <AdminOrderDrawer orderId={open} onClose={() => setOpen(null)} />
    </>
  );
}

function SellerOrders({ open, setOpen }: { open: string | null; setOpen: (id: string | null) => void }) {
  const [search, setSearch] = useState(""); const term = useDeferredValue(search);
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") as "all" | VendorOrderStatus | null) ?? "pending";
  const setStatus = (v: "all" | VendorOrderStatus) => { const n = new URLSearchParams(params); if (v === "pending") n.delete("status"); else n.set("status", v); setParams(n, { replace: true }); };
  const [page, setPage] = useState(1); const [exporting, setExporting] = useState(false);
  const stats = useQuery({ queryKey: ["vendor-order-stats"], queryFn: vendorApi.orders.stats, refetchInterval: 60_000 });
  const query_ = { page, limit: 15, ...(status !== "all" ? { status } : {}), ...(term ? { search: term } : {}) };
  const query = useQuery({ queryKey: ["orders", "seller", query_], queryFn: () => vendorApi.orders.list(query_), placeholderData: (old) => old });
  const exportAll = async () => {
    setExporting(true);
    try {
      const { page: _p, limit: _l, ...filters } = query_;
      const all = await fetchAll((page, limit) => vendorApi.orders.list({ ...filters, page, limit }));
      if (!all.length) { message.info("No orders here"); return; }
      exportCsv(`my-orders-${new Date().toISOString().slice(0, 10)}.csv`, all.map((o) => ({ order: o.orderNumber, reference: o.vendorOrderNumber, placed: o.placedAt ?? o.createdAt, shipTo: o.shippingAddress?.fullName, city: o.shippingAddress?.city, pincode: o.shippingAddress?.postalCode, payment: o.paymentMethod, delivery: o.deliveryMode ?? "courier", items: o.items?.reduce((n, i) => n + i.quantity, 0) ?? "", total: o.total / 100, youEarn: o.vendorEarning / 100, status: o.status, carrier: o.carrier, tracking: o.trackingNumber })));
      message.success(`${all.length} orders exported`);
    } catch (e) { message.error(getAuthError(e)); } finally { setExporting(false); }
  };
  const s = stats.data;
  const columns = [
    { title: "Order", render: (_: unknown, o: VendorOrderView) => <span><strong>{o.orderNumber}</strong>{hasCustomization(o.items) && <Tag color="orange" style={{ marginLeft: 6 }}>Made to order</Tag>}<br /><small className="modal-copy">#{o.vendorOrderNumber}</small></span> },
    { title: "Ship to", render: (_: unknown, o: VendorOrderView) => <span>{o.shippingAddress?.fullName ?? "—"}<br /><small className="modal-copy">{[o.shippingAddress?.city, o.shippingAddress?.postalCode].filter(Boolean).join(" ")}</small></span> },
    { title: "Placed", render: (_: unknown, o: VendorOrderView) => <span>{dateLabel(o.placedAt ?? o.createdAt)}<br />{isOverdue(o.status, o.createdAt) ? <Tag color="red">Overdue · {ageLabel(o.createdAt)}</Tag> : <small className="modal-copy">{ageLabel(o.placedAt ?? o.createdAt)}</small>}</span> },
    { title: "Items", render: (_: unknown, o: VendorOrderView) => o.items?.reduce((n, i) => n + i.quantity, 0) ?? 0 },
    { title: "Payment", render: (_: unknown, o: VendorOrderView) => <span><Tag color={o.paymentMethod === "cod" ? "gold" : undefined}>{o.paymentMethod === "cod" ? "Collect cash" : "Prepaid"}</Tag>{o.deliveryMode === "local" && <Tag color="cyan">Local delivery</Tag>}</span> },
    { title: "You earn", align: "right" as const, render: (_: unknown, o: VendorOrderView) => <strong>{money(o.vendorEarning)}</strong> },
    { title: "Status", render: (_: unknown, o: VendorOrderView) => <StatusTag value={o.status} /> },
  ];
  return (
    <>
      <PageHero kicker="Seller Hub" title="My orders" description="Confirm new orders, book a courier, and keep shoppers updated. Orders waiting more than 48 hours are marked overdue.">
        <Button icon={<FiDownload />} loading={exporting} onClick={() => void exportAll()}>Export</Button>
        <div className="page-stat"><strong>{s?.toShip ?? "—"}</strong><span>To ship</span></div>
      </PageHero>
      <section className="status-tabs seven" role="tablist">
        {SELLER_TABS.map((t) => {
          const n = s ? (t.key === "all" ? s.total : s.byStatus[t.key] ?? 0) : undefined;
          return <button key={t.key} type="button" role="tab" aria-selected={status === t.key} className={`status-tab ${status === t.key ? "active" : ""} ${t.key === "pending" && n ? "attention" : ""}`} onClick={() => { setStatus(t.key); setPage(1); }}><strong>{n ?? "—"}</strong><span>{t.label}</span><small>{t.hint}</small></button>;
        })}
      </section>
      <article className="panel directory-panel">
        <div className="table-toolbar"><Input prefix={<FiSearch />} placeholder="Order number…" style={{ maxWidth: 280 }} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} allowClear suffix={search ? <FiX onClick={() => setSearch("")} /> : undefined} /></div>
        <QueryView query={query} label="orders">
          <Table rowKey="id" rowClassName="clickable-row" columns={columns} dataSource={query.data?.items} loading={query.isFetching} scroll={{ x: 900 }} onRow={(o) => ({ onClick: () => setOpen(o.id) })}
            locale={{ emptyText: status === "pending" ? "No new orders. You're all caught up." : "No orders here" }}
            pagination={{ current: page, pageSize: 15, total: query.data?.total, showSizeChanger: false, onChange: setPage }} />
        </QueryView>
      </article>
      <VendorOrderDrawer orderId={open} onClose={() => setOpen(null)} />
    </>
  );
}

export default function Orders() {
  const vendor = useIsVendor();
  const [params, setParams] = useSearchParams();
  // The open order lives in the URL so it can be shared or bookmarked.
  const open = params.get("id");
  const setOpen = (id: string | null) => { if (id) params.set("id", id); else params.delete("id"); setParams(params, { replace: true }); };
  return <div className="modern-page">{vendor ? <SellerOrders open={open} setOpen={setOpen} /> : <AdminOrders open={open} setOpen={setOpen} />}</div>;
}

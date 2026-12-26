import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button, DatePicker, Empty, Segmented, Space, Table, Tag, message } from "../../ui";
import dayjs, { type Dayjs } from "dayjs";
import { FiDownload } from "react-icons/fi";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { exportCsv, money, titleCase } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { analyticsApi, type PeriodStats } from "../../api/commerce";
import { PageHero, QueryView } from "../../components/ui";
import { useIsVendor } from "../../components/roles";
import VendorPicker from "../../components/VendorPicker";

const ORANGE = "#eb6834"; const BLUE = "#2a78d6"; const GRID = "#ecebe8"; const INK = "#52514e";
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const axisMoney = (paise: number) => `₹${compact.format(paise / 100)}`;
const dayLabel = (iso: string) => dayjs(iso).format("D MMM");

/** Change vs the previous period, shown as +12% / −4%. `inverse` for metrics where lower is better. */
function Delta({ now, before, inverse }: { now: number; before: number; inverse?: boolean }) {
  if (!before) return now ? <Tag color="blue">New</Tag> : null;
  const pct = Math.round(((now - before) / before) * 100);
  if (!pct) return <Tag>±0%</Tag>;
  const good = inverse ? pct < 0 : pct > 0;
  return <Tag color={good ? "green" : "red"}>{pct > 0 ? "+" : ""}{pct}%</Tag>;
}

const KPIS: { key: keyof PeriodStats; label: string; format: (v: number) => string; inverse?: boolean }[] = [
  { key: "revenue", label: "Sales", format: money }, { key: "orders", label: "Orders", format: String },
  { key: "units", label: "Units sold", format: String }, { key: "averageOrder", label: "Average order", format: money },
  { key: "returnRate", label: "Return rate", format: (v) => `${v}%`, inverse: true }, { key: "cancelled", label: "Cancelled", format: String, inverse: true },
];

/** Sales analytics: a seller sees their store; admins see the marketplace or one seller. */
export default function Analytics() {
  const vendor = useIsVendor(); const scope = vendor ? "vendor" : "admin";
  const [days, setDays] = useState(30); const [vendorId, setVendorId] = useState<string>();
  const [month, setMonth] = useState<Dayjs>(dayjs().startOf("month")); const [exporting, setExporting] = useState(false);
  const query = useQuery({ queryKey: ["analytics", scope, days, vendorId], queryFn: () => analyticsApi.get(scope, days, vendorId), placeholderData: (old) => old });
  const a = query.data;
  // The API returns only days with sales: fill the gaps with zero so quiet days show on the chart.
  const daily = useMemo(() => {
    if (!a) return [];
    const byDay = new Map(a.daily.map((d) => [d.day, d]));
    const start = dayjs().subtract(days - 1, "day").startOf("day");
    return Array.from({ length: days }, (_, i) => { const day = start.add(i, "day").format("YYYY-MM-DD"); return byDay.get(day) ?? { day, revenue: 0, orders: 0 }; });
  }, [a, days]);
  const bestDay = daily.reduce<{ day: string; revenue: number } | null>((m, d) => (Number(d.revenue) > (m?.revenue ?? 0) ? { day: d.day, revenue: Number(d.revenue) } : m), null);

  const exportReport = async () => {
    setExporting(true);
    try {
      const from = month.format("YYYY-MM-DD"); const to = month.add(1, "month").format("YYYY-MM-DD");
      const rows = await analyticsApi.salesReport(scope, from, to, vendorId);
      if (!rows.length) { message.info("No sales in that month"); return; }
      const rupees = (v: unknown) => (Number(v) / 100).toFixed(2);
      exportCsv(`sales-${month.format("YYYY-MM")}.csv`, rows.map((r) => ({ ...r, unitPrice: rupees(r.unitPrice), discount: rupees(r.discount), tax: rupees(r.tax), total: rupees(r.total) })));
    } catch (e) { message.error(getAuthError(e)); } finally { setExporting(false); }
  };

  return <div className="modern-page">
    <PageHero kicker={vendor ? "Seller Hub" : "Marketplace"} title="Analytics" description={vendor ? "How your store is doing: sales, best sellers, returns and stock to watch." : "Marketplace sales, categories and top sellers. Pick a seller to see their numbers."}>
      <Space wrap>
        {!vendor && <VendorPicker value={vendorId} onChange={setVendorId} allowClear placeholder="All sellers" />}
        <Segmented value={days} onChange={(v) => setDays(Number(v))} options={[{ value: 7, label: "7 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" }, { value: 365, label: "1 year" }]} />
      </Space>
    </PageHero>
    <QueryView query={query} label="analytics">
      {a && <>
        <p className="modal-copy" style={{ margin: "0 0 8px" }}>Compared with the {days} days before. Cancelled and unpaid orders don&apos;t count as sales; returns show in the return rate.</p>
        <section className="stat-grid">
          {KPIS.map((k) => <article className="stat-card" key={k.key}><div><span>{k.label}</span><h3>{k.format(Number(a.current[k.key] ?? 0))} <Delta now={Number(a.current[k.key] ?? 0)} before={Number(a.previous[k.key] ?? 0)} inverse={k.inverse} /></h3></div></article>)}
        </section>
        <div className="dashboard-grid">
          <article className="panel">
            <div className="panel-heading"><div><span>Trend</span><h3>Daily sales</h3></div><small className="modal-copy">Previous {days} days: {money(a.previous.revenue)}{bestDay ? ` · best day ${dayjs(bestDay.day).format("D MMM")} (${money(bestDay.revenue)})` : ""}</small></div>
            {a.daily.length ? <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="day" tickFormatter={dayLabel} tick={{ fill: INK, fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis tickFormatter={axisMoney} tick={{ fill: INK, fontSize: 12 }} tickLine={false} axisLine={false} width={64} />
                <Tooltip formatter={(v: number, name: string) => (name === "Orders" ? v : money(v))} labelFormatter={(l: string) => dayjs(l).format("ddd, D MMM YYYY")} />
                <Area type="monotone" dataKey="orders" name="Orders" stroke="transparent" fill="transparent" yAxisId={1} />
                <YAxis yAxisId={1} hide />
                <Area type="monotone" dataKey="revenue" name="Sales" stroke={ORANGE} fill={ORANGE} fillOpacity={0.12} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer> : <Empty description="No sales in this period" />}
          </article>
          <article className="panel">
            <div className="panel-heading"><div><span>Mix</span><h3>Top categories</h3></div></div>
            {a.topCategories.length ? <ResponsiveContainer width="100%" height={260}>
              <BarChart data={a.topCategories} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid stroke={GRID} horizontal={false} />
                <XAxis type="number" tickFormatter={axisMoney} tick={{ fill: INK, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fill: INK, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v: number) => money(v)} />
                <Bar dataKey="revenue" name="Sales" fill={BLUE} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer> : <Empty description="No sales yet" />}
          </article>
        </div>
        <div className="dashboard-grid">
          <article className="panel directory-panel">
            <div className="panel-heading"><div><span>Products</span><h3>Best sellers</h3></div></div>
            <Table size="small" rowKey="productId" pagination={false} dataSource={a.topProducts} locale={{ emptyText: <Empty description="No sales yet" /> }} columns={[
              { title: "Product", dataIndex: "name" }, { title: "Units", dataIndex: "units", width: 80 }, { title: "Sales", align: "right" as const, render: (_: unknown, r) => money(r.revenue) },
            ]} />
          </article>
          {vendor ? <article className="panel directory-panel">
            <div className="panel-heading"><div><span>Stock</span><h3>Restock soon</h3></div><Link to="/inventory">Open inventory</Link></div>
            <Table size="small" rowKey="sku" pagination={false} dataSource={a.lowStock} locale={{ emptyText: <Empty description="Stock levels look healthy" /> }} columns={[
              { title: "Product", render: (_: unknown, r) => <span>{r.name}<br /><small className="modal-copy">{r.variant} · {r.sku}</small></span> },
              { title: "Left", width: 80, render: (_: unknown, r) => <Tag color={r.stock ? "orange" : "red"}>{r.stock}</Tag> },
            ]} />
          </article> : <article className="panel directory-panel">
            <div className="panel-heading"><div><span>Sellers</span><h3>Top stores</h3></div></div>
            <Table size="small" rowKey="vendorId" pagination={false} dataSource={a.topVendors} locale={{ emptyText: <Empty description="No sales yet" /> }} columns={[
              { title: "Store", dataIndex: "storeName" }, { title: "Orders", dataIndex: "orders", width: 80 }, { title: "Sales", align: "right" as const, render: (_: unknown, r) => money(r.revenue) },
            ]} />
          </article>}
        </div>
        <article className="panel">
          <div className="panel-heading"><div><span>Returns</span><h3>Why items come back</h3></div></div>
          {a.returnReasons.length ? <Space wrap>{a.returnReasons.map((r) => <Tag key={r.reason}>{titleCase(r.reason)} · {r.count}</Tag>)}</Space> : <p className="modal-copy">No returns in this period.</p>}
        </article>
      </>}
    </QueryView>
    <article className="panel">
      <div className="panel-heading"><div><span>Reports</span><h3>Monthly sales report</h3></div></div>
      <p className="modal-copy">Every order line in the month (product, SKU, quantity, price, discount, GST, status, ship-to state), for your books or GST filing.</p>
      <Space wrap><DatePicker picker="month" value={month} onChange={(m) => m && setMonth(m)} allowClear={false} disabledDate={(d) => d.isAfter(dayjs(), "month")} /><Button icon={<FiDownload />} loading={exporting} onClick={exportReport}>Download CSV</Button></Space>
    </article>
  </div>;
}

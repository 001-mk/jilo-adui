import InsightsCard from "./InsightsCard";
import { lazy, Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Avatar, Button, Empty, Progress, Select, Skeleton, Tag } from "../../ui";
import { FiArrowRight, FiBox, FiCalendar, FiCheckCircle, FiDollarSign, FiShoppingBag, FiTrendingUp, FiTruck, FiUserPlus, FiUsers } from "react-icons/fi";

const StatusDonut = lazy(() => import("./StatusDonut"));
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { marketplaceApi, type AdminDashboard, type VendorDashboard } from "../../api/marketplace";
import { money, titleCase } from "../../api/admin";
import { getAuthError, getRequestId, isTransientError } from "../../api/auth";
import { ROLE_LABELS } from "../../config/permissions";
import { RecentActivity, SellerStrip, WorkQueues } from "./RoleWidgets";
import type { RootState, UserRole } from "../../types/auth";

const colors = ["#f26522", "#ff9b54", "#ffc078", "#9c4f22", "#e7a36f", "#6f3920"];
const periodOptions = [{ value: 7, label: "Last 7 days" }, { value: 30, label: "Last 30 days" }, { value: 90, label: "Last 90 days" }];
const dateNow = () => new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
const statusTone = (status: string) => status === "completed" || status === "delivered" ? "green" : status === "cancelled" ? "red" : status.includes("payment") ? "blue" : "orange";

type Stat = { label: string; value: string | number; note: string; icon: typeof FiBox; to?: string; attention?: boolean };

function DashboardContent({ role }: { role: UserRole }) {
  const user = useSelector((state: RootState) => state.auth_slice.value);
  const vendor = role === "vendor"; const support = role === "staff"; const [days, setDays] = useState(30);
  const query = useQuery({ queryKey: ["dashboard", role, days], queryFn: () => marketplaceApi.dashboard(vendor, days), placeholderData: (previous) => previous });
  if (query.isLoading) return <div className="modern-page dashboard-page"><Skeleton active paragraph={{ rows: 16 }} /></div>;
  if (query.isError && !query.data) {
    const busy = isTransientError(query.error); const requestId = getRequestId(query.error);
    return <div className="modern-page dashboard-page"><section className="dashboard-hero dashboard-hero-error"><div><span className="page-kicker">{busy ? "Server busy" : "Connection issue"}</span><h2>{busy ? "The dashboard is taking a moment." : "The dashboard could not load live data."}</h2><p>{busy ? "The API or its database is briefly overloaded or unreachable. Your data is safe; try again in a few seconds." : <>Your account and marketplace data are safe. The API returned: {getAuthError(query.error)}</>}</p>{requestId && <p><small>Request ID: <code>{requestId}</code></small></p>}<Button type="primary" loading={query.isFetching} onClick={() => query.refetch()}>Retry dashboard</Button></div></section></div>;
  }

  const data = query.data!; const admin = vendor ? null : data as AdminDashboard; const store = vendor ? data as VendorDashboard : null;
  const statuses = Object.entries(data.ordersByStatus || {}).map(([name, value]) => ({ name: titleCase(name), value: Number(value) || 0 })).filter((item) => item.value > 0);
  const orderTotal = statuses.reduce((sum, item) => sum + item.value, 0);
  const adminStats: Stat[] = !admin ? [] : support ? [
    { label: "Orders monitored", value: admin.orders, note: "Customer and fulfilment support", icon: FiShoppingBag, to: "/orders" },
    { label: "Customers", value: admin.customers, note: admin.newCustomers + " new in this period", icon: FiUsers, to: "/users" },
    { label: "Products to review", value: admin.productsPendingReview, note: "Marketplace moderation queue", icon: FiBox, to: "/product/all_product", attention: admin.productsPendingReview > 0 },
    { label: "Active stores", value: admin.vendors.active, note: "Approved marketplace vendors", icon: FiCheckCircle, to: "/vendors" },
  ] : [
    { label: "Gross merchandise value", value: money(admin.gmv), note: "Across all marketplace orders", icon: FiDollarSign, to: "/finance" },
    { label: "Orders", value: admin.orders, note: days + "-day marketplace volume", icon: FiShoppingBag, to: "/orders" },
    { label: "Active vendors", value: admin.vendors.active, note: admin.vendors.pendingApproval + " awaiting approval", icon: FiUsers, to: "/vendors", attention: admin.vendors.pendingApproval > 0 },
    { label: "Products to review", value: admin.productsPendingReview, note: "Waiting for catalog approval", icon: FiBox, to: "/product/all_product", attention: admin.productsPendingReview > 0 },
  ];
  const vendorStats: Stat[] = !store ? [] : [
    { label: "Gross sales", value: money(store.sales), note: days + "-day store revenue", icon: FiTrendingUp, to: "/store/earnings" },
    { label: "Your earnings", value: money(store.earnings), note: "After marketplace commission", icon: FiDollarSign, to: "/store/earnings" },
    { label: "Orders", value: store.orders, note: "Customer orders this period", icon: FiShoppingBag, to: "/orders" },
    { label: "Ready to fulfil", value: store.ordersToFulfil, note: "Orders needing your action", icon: FiTruck, to: "/orders", attention: store.ordersToFulfil > 0 },
  ];
  const stats = vendor ? vendorStats : adminStats;

  return <div className="modern-page dashboard-page">
    <section className="dashboard-hero">
      <div><span className="page-kicker">{ROLE_LABELS[role]} workspace</span><h2>{vendor ? "Grow your store, one order at a time." : support ? "Keep customers moving and content trusted." : "Your marketplace, clearly in control."}</h2><p>Welcome back, {user.name?.split(" ")[0] || "Operator"}. {vendor ? "Sales, fulfilment, catalog health and earnings are ready." : support ? "Prioritise open conversations, moderation and order support." : "Track commerce, sellers, approvals and marketplace health from one place."}</p><div className="dashboard-date"><FiCalendar /> {dateNow()} · Live data</div></div>
      <div className="dashboard-hero-control"><small>REPORTING PERIOD</small><Select value={days} onChange={setDays} options={periodOptions} /></div>
    </section>

    {query.isError && <Alert type="warning" showIcon message="Showing the last loaded numbers. Refreshing failed." action={<Button size="small" onClick={() => query.refetch()}>Retry</Button>} />}
    {admin && !admin.orders && !admin.vendors.active && !admin.vendors.pendingApproval && !(admin.recentOrders ?? []).length && <Alert type="info" showIcon message="No marketplace activity yet" description="There are no orders or vendors yet, so the numbers below are zero. They fill in as vendors join and customers place orders." />}
    <section className="dashboard-stat-grid">{stats.map(({ label, value, note, icon: Icon, to, attention }) => <Link to={to ?? "#"} className={"dashboard-stat " + (attention ? "attention" : "")} key={label}><span className="dashboard-stat-icon"><Icon /></span><div><small>{label}</small><strong>{value}</strong><em>{note}</em></div><FiArrowRight className="dashboard-stat-arrow" /></Link>)}</section>

    <section className="dashboard-section-head"><div><small>ACTION CENTRE</small><h3>{vendor ? "Your to-do and shortcuts" : "Work waiting for your team"}</h3></div><span>Open a queue to take action</span></section>
    {vendor ? <SellerStrip /> : <WorkQueues role={role} />}
    {vendor && <InsightsCard />}

    <section className="dashboard-main-grid">
      <article className="panel dashboard-chart-panel"><div className="panel-heading"><div><span>Order pipeline</span><h3>Status distribution</h3></div><Tag color="orange">{data.periodDays} days</Tag></div>
        {statuses.length ? <div className="status-chart dashboard-donut"><div className="donut-wrap"><Suspense fallback={<Skeleton.Node active style={{ width: "100%", height: 260 }} />}><StatusDonut data={statuses} colors={colors} /></Suspense><div className="donut-centre"><strong>{orderTotal}</strong><span>orders</span></div></div><div className="chart-legend">{statuses.map((item, index) => <div key={item.name}><i style={{ background: colors[index % colors.length] }} /><span>{item.name}</span><strong>{item.value}</strong></div>)}</div></div> : <Empty description="No orders in this period" />}
      </article>

      {admin ? <article className="panel dashboard-partners"><div className="panel-heading"><div><span>Partner performance</span><h3>Top vendors</h3></div><Link to="/vendors">All vendors <FiArrowRight /></Link></div><div className="ranking-list">{(admin.topVendors ?? []).map((item, index) => <Link to={"/vendors?id=" + item.vendorId} key={item.vendorId}><span className="rank">{index + 1}</span><Avatar>{item.storeName?.[0] ?? "V"}</Avatar><span><strong>{item.storeName || "Vendor"}</strong><small>{money(item.commission)} commission</small></span><b>{money(item.sales)}</b></Link>)}{!(admin.topVendors ?? []).length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No vendor sales in this period" />}</div>{(admin.vendors?.pendingApproval ?? 0) > 0 && <Link to="/vendors?status=pending" className="dashboard-callout"><FiUserPlus /><span><strong>{admin.vendors.pendingApproval} vendor applications</strong><small>Review businesses waiting to join</small></span><FiArrowRight /></Link>}</article>
      : <article className="panel dashboard-catalog-health"><div className="panel-heading"><div><span>Catalog health</span><h3>Your product pipeline</h3></div><Link to="/product/all_product">Manage products <FiArrowRight /></Link></div><div className="catalog-health-list">{Object.entries(store!.productsByStatus ?? {}).map(([name, rawCount], index) => { const count = Number(rawCount) || 0; const total = Object.values(store!.productsByStatus ?? {}).reduce((sum, value) => sum + (Number(value) || 0), 0); return <div key={name}><span><strong>{titleCase(name)}</strong><small>{count} product{count === 1 ? "" : "s"}</small></span><Progress percent={total ? Math.round(count / total * 100) : 0} showInfo={false} strokeColor={colors[index % colors.length]} /></div>; })}</div><Link to="/product/all_product?stock=low" className={"dashboard-callout " + (store!.lowStock?.length ? "attention" : "") }><FiBox /><span><strong>{store!.lowStock?.length || 0} low-stock product{store!.lowStock?.length === 1 ? "" : "s"}</strong><small>Restock before customers miss out</small></span><FiArrowRight /></Link></article>}
    </section>

    {admin && <article className="panel dashboard-orders"><div className="panel-heading"><div><span>Latest marketplace activity</span><h3>Recent orders</h3></div><Link to="/orders">View all orders <FiArrowRight /></Link></div>{(admin.recentOrders ?? []).length ? <div className="dashboard-order-list">{(admin.recentOrders ?? []).map((order) => <Link to={`/orders?id=${order.id}`} key={order.id}><span><strong>{order.orderNumber}</strong><small>{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(order.createdAt))}</small></span><Tag color={statusTone(order.paymentStatus)}>{titleCase(order.paymentStatus)}</Tag><b>{money(order.grandTotal)}</b><Tag color={statusTone(order.status)}>{titleCase(order.status)}</Tag><FiArrowRight /></Link>)}</div> : <Empty description="No recent orders" />}</article>}
    {role === "superadmin" && <RecentActivity />}
  </div>;
}

export default function Dashboard() {
  const role = useSelector((state: RootState) => state.auth_slice.value.role);
  if (!role) return <div className="modern-page dashboard-page"><Empty description="Your session has no dashboard role. Sign out and sign in again with a staff or seller account." /></div>;
  return <DashboardContent role={role} />;
}

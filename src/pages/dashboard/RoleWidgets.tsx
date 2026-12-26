import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Empty, Tag } from "../../ui";
import { FiActivity, FiAlertCircle, FiBox, FiDollarSign, FiHelpCircle, FiInbox, FiMessageSquare, FiPercent, FiPlus, FiRotateCcw, FiShoppingBag, FiTruck } from "react-icons/fi";
import { dateLabel, money, opsApi, vendorPortalApi } from "../../api/admin";
import { useNavCounts } from "../../components/navbar/useNavCounts";
import type { UserRole } from "../../types/auth";

/** Things waiting for someone on the operations team, with a link straight to each queue. */
export function WorkQueues({ role }: { role: UserRole }) {
  const counts = useNavCounts(role);
  const q = counts.data ? { enquiries: counts.data.enquiriesNew, comments: counts.data.commentsPending, products: counts.data.productsPending, vendors: counts.data.vendorsPending } : undefined;
  const tiles = [
    { label: "New enquiries", value: q?.enquiries, to: "/enquiries", icon: FiInbox, roles: ["superadmin", "admin", "staff"] },
    { label: "Comments to moderate", value: q?.comments, to: "/blogs/blog_coments", icon: FiMessageSquare, roles: ["superadmin", "admin", "staff"] },
    { label: "Products awaiting review", value: q?.products, to: "/product/all_product", icon: FiBox, roles: ["superadmin", "admin", "staff"] },
    { label: "Vendor applications", value: q?.vendors, to: "/vendors", icon: FiShoppingBag, roles: ["superadmin", "admin"] },
  ].filter((t) => t.roles.includes(role));
  return (
    <section className="queue-grid">
      {tiles.map(({ label, value, to, icon: Icon }) => (
        <Link key={label} to={to} className={`queue-tile ${value ? "has-work" : ""}`}>
          <Icon /><span><strong>{value ?? "—"}</strong><small>{label}</small></span>
        </Link>
      ))}
    </section>
  );
}

/** Super admin: the latest audited actions across the platform. */
export function RecentActivity() {
  const log = useQuery({ queryKey: ["audit", "recent"], queryFn: () => opsApi.audit({ limit: 8 }) });
  return (
    <article className="panel">
      <div className="panel-heading"><div><span>Security</span><h3><FiActivity /> Recent activity</h3></div><Link to="/audit-log">Full audit log →</Link></div>
      {log.data?.items.length ? (
        <div className="ranking-list">{log.data.items.map((e) => <div key={e.id}><span><strong>{e.action}</strong><small>{e.actorEmail ?? e.actorRole ?? "System"} · {dateLabel(e.createdAt, true)}</small></span>{e.entityType && <Tag>{e.entityType}</Tag>}</div>)}</div>
      ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={log.isError ? "Audit log unavailable" : "No activity yet"} />}
    </article>
  );
}

/** Seller: money at a glance and the jobs they do most. */
export function SellerStrip() {
  const balance = useQuery({ queryKey: ["vendor-balance"], queryFn: vendorPortalApi.balance, retry: false });
  const c = useNavCounts("vendor").data ?? {};
  const unread = c.messagesUnread ?? 0;
  // Things only the seller can unblock: shown first, and only when there is something to do.
  const todo = [
    { n: c.ordersToFulfil ?? 0, to: "/orders", icon: FiTruck, one: "order to ship", many: "orders to ship", hint: "Confirm and hand over to the courier" },
    { n: c.returnsWaiting ?? 0, to: "/returns", icon: FiRotateCcw, one: "return to decide", many: "returns to decide", hint: "Approved automatically if you wait" },
    { n: c.questionsWaiting ?? 0, to: "/questions", icon: FiHelpCircle, one: "question waiting", many: "questions waiting", hint: "Answers appear on your product page" },
    { n: c.productsRejected ?? 0, to: "/product/all_product?status=rejected", icon: FiAlertCircle, one: "product sent back", many: "products sent back", hint: "Fix and resubmit to go live" },
  ].filter((t) => t.n > 0);
  return (
    <section className="queue-grid">
      {unread > 0 && <Link to="/messages?unread=1" className="queue-tile has-work chat-alert"><FiMessageSquare /><span><strong>{unread} unread chat{unread === 1 ? "" : "s"}</strong><small>Shoppers are waiting for your reply</small></span></Link>}
      {todo.map((t) => <Link key={t.to} to={t.to} className="queue-tile has-work"><t.icon /><span><strong>{t.n} {t.n === 1 ? t.one : t.many}</strong><small>{t.hint}</small></span></Link>)}
      <Link to="/store/earnings" className="queue-tile"><FiDollarSign /><span><strong>{balance.data ? money(balance.data.available) : "—"}</strong><small>Available to withdraw</small></span></Link>
      <Link to="/product/all_product?new=1" className="queue-tile"><FiPlus /><span><strong>Add product</strong><small>List something new</small></span></Link>
      <Link to="/store/coupons" className="queue-tile"><FiPercent /><span><strong>Run a promotion</strong><small>Create a store coupon</small></span></Link>
    </section>
  );
}


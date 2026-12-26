import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Avatar, Button, Empty, Modal, Select, Skeleton, Space, Switch, Table, Tabs, Tag, Tooltip, message } from "../../ui";
import { FiArrowLeft, FiHeart, FiMail, FiMessageSquare, FiMonitor, FiPercent, FiShoppingCart, FiStar, FiUser } from "react-icons/fi";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../../types/auth";
import { getAuthError } from "../../api/auth";
import { adminApi, dateLabel, money, opsApi, type Order } from "../../api/admin";
import { PageHero, QueryView, StatusTag } from "../../components/ui";
import { useCan } from "../../components/roles";
import { fullName, useCustomerStatus } from "./customers";

export default function UserDetails() {
  const { id = "" } = useParams(); const navigate = useNavigate(); const canManage = useCan("customers.manage"); const status = useCustomerStatus(); const client = useQueryClient();
  const superAdmin = useSelector((s: RootState) => s.auth_slice.value.role) === "superadmin";
  const [page, setPage] = useState(1);
  const user = useQuery({ queryKey: ["customer", id], queryFn: () => adminApi.customers.get(id), enabled: Boolean(id) });
  const summary = useQuery({ queryKey: ["customer-summary", id], queryFn: () => adminApi.customers.summary(id), enabled: Boolean(id) });
  const params = { page, limit: 10, userId: id };
  const orders = useQuery({ queryKey: ["orders", "customer", params], queryFn: () => adminApi.orders.list(params), enabled: Boolean(id), placeholderData: (old) => old });
  const promote = useMutation({ mutationFn: (role: "support" | "admin") => opsApi.setRole(id, role), onSuccess: () => { message.success("Team access granted. Manage them under Team & roles."); client.invalidateQueries({ queryKey: ["customer", id] }); }, onError: (e) => message.error(getAuthError(e)) });

  if (user.isLoading) return <div className="modern-page"><Skeleton active paragraph={{ rows: 10 }} /></div>;
  if (!user.data) return <div className="modern-page"><Empty description="Customer not found"><Button onClick={() => navigate("/users")}>Back to customers</Button></Empty></div>;
  const u = user.data; const s = summary.data; const e = s?.engagement ?? {};
  const engagement = [
    { icon: FiStar, label: "Reviews written", value: e.reviews }, { icon: FiMessageSquare, label: "Blog comments", value: e.comments },
    { icon: FiHeart, label: "Favourites saved", value: e.wishlist }, { icon: FiShoppingCart, label: "Items in cart now", value: e.cart },
    { icon: FiPercent, label: "Coupons used", value: e.coupons }, { icon: FiMonitor, label: "Signed-in devices", value: e.sessions },
  ];

  return (
    <div className="modern-page">
      <PageHero kicker="Customer profile" title={fullName(u)} description={`Customer since ${dateLabel(u.createdAt)}`}>
        <Button icon={<FiMail />} href={`mailto:${u.email}`}>Email</Button>
        <Button icon={<FiArrowLeft />} onClick={() => navigate("/users")}>All customers</Button>
      </PageHero>

      <article className="panel profile-header">
        <Avatar size={72} src={u.avatarUrl} icon={<FiUser />} />
        <div className="profile-main">
          <strong>{fullName(u)}</strong>
          <span>{u.email}{u.phone ? ` · ${u.phone}` : ""}</span>
          <Space size={6} wrap>
            <StatusTag value={u.status} />
            {u.emailVerifiedAt ? <Tooltip title={`Confirmed ${dateLabel(u.emailVerifiedAt)}`}><Tag color="green">Email confirmed</Tag></Tooltip> : <Tag color="orange">Email not confirmed</Tag>}
            <Tag>Last sign-in: {u.lastLoginAt ? dateLabel(u.lastLoginAt, true) : "never"}</Tag>
          </Space>
        </div>
        <div className="profile-actions">
          <span className="modal-copy">Account access</span>
          <Switch checkedChildren="Active" unCheckedChildren="Suspended" checked={u.status === "active"} disabled={!canManage || u.status === "deleted"} loading={status.isPending} onChange={(on) => status.toggle(u, on)} />
        </div>
      </article>

      <section className="metric-grid customer-metrics">
        <div className="metric"><span>Orders placed</span><strong>{s?.orders.placed ?? "—"}</strong><small>{s ? `${s.orders.completed} completed · ${s.orders.cancelled} cancelled` : ""}</small></div>
        <div className="metric"><span>Total spent</span><strong>{s ? money(s.orders.spent) : "—"}</strong><small>{s?.orders.cod ? `${s.orders.cod} paid cash on delivery` : "All paid online"}</small></div>
        <div className="metric"><span>Average order</span><strong>{s ? money(s.orders.averageOrder) : "—"}</strong></div>
        <div className="metric"><span>Saved with coupons</span><strong>{s ? money(s.orders.saved) : "—"}</strong></div>
        <div className="metric"><span>Last order</span><strong>{s?.orders.lastOrderAt ? dateLabel(s.orders.lastOrderAt) : "No orders"}</strong><small>{s?.orders.firstOrderAt ? `First on ${dateLabel(s.orders.firstOrderAt)}` : ""}</small></div>
      </section>

      <article className="panel directory-panel">
        <Tabs items={[
          {
            key: "orders", label: `Orders (${orders.data?.total ?? 0})`, children: (
              <QueryView query={orders} label="orders">
                <Table rowKey="id" rowClassName="clickable-row" dataSource={orders.data?.items} loading={orders.isFetching} scroll={{ x: 760 }} onRow={(o) => ({ onClick: () => navigate(`/orders?id=${o.id}`) })}
                  locale={{ emptyText: "This customer hasn't ordered yet" }}
                  pagination={{ current: page, pageSize: 10, total: orders.data?.total, showSizeChanger: false, onChange: setPage }} columns={[
                    { title: "Order", dataIndex: "orderNumber", render: (v: string) => <strong style={{ whiteSpace: "nowrap" }}>{v}</strong> },
                    { title: "Placed", render: (_: unknown, o: Order) => dateLabel(o.placedAt ?? o.createdAt) },
                    { title: "Sellers", render: (_: unknown, o: Order) => o.vendorOrders.map((v) => <Tag key={v.id}>{v.vendor?.storeName ?? "Seller"}</Tag>) },
                    { title: "Payment", render: (_: unknown, o: Order) => <span><Tag>{o.paymentMethod === "cod" ? "COD" : "Online"}</Tag><StatusTag value={o.paymentStatus} /></span> },
                    { title: "Total", align: "right" as const, dataIndex: "grandTotal", render: (v: number) => <strong>{money(v)}</strong> },
                    { title: "Status", dataIndex: "status", render: (v: string) => <StatusTag value={v} /> },
                  ]} />
              </QueryView>
            ),
          },
          {
            key: "addresses", label: `Addresses (${s?.addresses.length ?? 0})`, children: s?.addresses.length ? (
              <div className="address-grid">
                {s.addresses.map((a) => (
                  <div key={a.id} className="address-card">
                    <Space size={6}><strong>{a.fullName}</strong><Tag>{a.label}</Tag>{a.isDefault && <Tag color="orange">Default</Tag>}</Space>
                    <span>{[a.line1, a.line2, a.landmark].filter(Boolean).join(", ")}</span>
                    <span>{a.city}, {a.state} {a.postalCode}</span>
                    <span>{a.phone}{a.alternatePhone ? ` · ${a.alternatePhone}` : ""}</span>
                  </div>
                ))}
              </div>
            ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No saved addresses" />,
          },
          {
            key: "engagement", label: "Engagement", children: (
              <Space orientation="vertical" size="large" style={{ width: "100%" }}>
                <div className="metric-grid">{engagement.map(({ icon: Icon, label, value }) => <div key={label} className="metric"><span className="inline-icon"><Icon /> {label}</span><strong>{value ?? "—"}</strong></div>)}</div>
                <div>
                  <h4>Favourite stores</h4>
                  {s?.favouriteStores.length ? (
                    <Table size="small" rowKey="id" pagination={false} dataSource={s.favouriteStores} columns={[
                      { title: "Store", render: (_: unknown, f) => <Link to={`/vendors?id=${f.id}`}>{f.storeName}</Link> },
                      { title: "Orders", dataIndex: "orders" },
                      { title: "Spent", render: (_: unknown, f) => money(f.spent) },
                    ]} />
                  ) : <p className="modal-copy">No purchases yet.</p>}
                </div>
              </Space>
            ),
          },
          ...(superAdmin && u.role === "customer" && u.status === "active" ? [{
            key: "team", label: "Team access", children: (
              <div>
                <p className="modal-copy">Hire this person into the team without a new account. Their sessions are signed out so the new role applies immediately.</p>
                <Select placeholder="Give a team role…" style={{ width: 260 }} value={null} loading={promote.isPending} onChange={(role: "support" | "admin") => Modal.confirm({ title: `Make ${fullName(u)} ${role === "admin" ? "an admin" : "support staff"}?`, okText: "Confirm", onOk: () => promote.mutateAsync(role) })} options={[{ value: "support", label: "Support — read & moderate" }, { value: "admin", label: "Admin — run the marketplace" }]} />
              </div>
            ),
          }] : []),
        ]} />
      </article>
    </div>
  );
}

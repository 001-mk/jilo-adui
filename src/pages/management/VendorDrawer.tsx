import { VendorRouteCard } from "../../components/RoutePanels";
import { AdminKycPanel, KycTag } from "../../components/KycPanels";
import { agreementApi, siteApi, storefrontApi, type StoreBanner } from "../../api/operations";
import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Alert, Avatar, Button, Descriptions, Drawer, Empty, InputNumber, Modal, Progress, Rate, Skeleton, Space, Switch, Table, Tabs, Tag, Tooltip, message } from "../../ui";
import { FiAlertTriangle, FiCheckCircle, FiExternalLink, FiEye, FiShield, FiShoppingBag, FiXCircle } from "react-icons/fi";
import { useSelector } from "react-redux";
import { marketplaceApi } from "../../api/marketplace";
import { adminApi, dateLabel, money, opsApi, titleCase, type Order, type PayoutDetails, type Product, type VendorDetail } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import type { RootState } from "../../types/auth";
import { PROJECT } from "../../config/project";
import { StatusTag } from "../../components/ui";
import { useCan } from "../../components/roles";

export type Decision = { vendor: Pick<VendorDetail, "id" | "storeName">; action: "reject" | "suspend" };

const BANK_COOLDOWN_MS = 48 * 60 * 60 * 1000; // mirrors the API: payouts pause after a bank change
const yes = (ok: boolean, okText: string, noText: string) => ok ? <Tag icon={<FiCheckCircle />} color="green">{okText}</Tag> : <Tag icon={<FiXCircle />} color="orange">{noText}</Tag>;
const Metric = ({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) => <div className="metric"><span>{label}</span><strong>{value}</strong>{hint && <small>{hint}</small>}</div>;

function Overview({ v, onboarding }: { v: VendorDetail; onboarding: { label: string; done: boolean }[] }) {
  const summary = useQuery({ queryKey: ["vendor-summary", v.id], queryFn: () => opsApi.vendorSummary(v.id) });
  const owner = summary.data?.owner;
  const done = onboarding.filter((s) => s.done).length;
  return (
    <Space orientation="vertical" size="large" style={{ width: "100%" }}>
      {v.statusReason && <Alert type={v.status === "approved" ? "info" : "warning"} showIcon message="Last decision note" description={v.statusReason} />}
      <article className="panel">
        <div className="panel-heading"><div><span>Store setup</span><h3>{done} of {onboarding.length} steps complete</h3></div><Progress type="circle" size={46} percent={Math.round((done / onboarding.length) * 100)} /></div>
        <div className="checklist">{onboarding.map((s) => <span key={s.label} className={s.done ? "done" : ""}>{s.done ? <FiCheckCircle /> : <FiAlertTriangle />} {s.label}</span>)}</div>
      </article>
      <Descriptions bordered size="small" column={2} items={[
        { label: "Store email", children: <a href={`mailto:${v.contactEmail}`}>{v.contactEmail}</a> }, { label: "Store phone", children: <a href={`tel:${v.contactPhone}`}>{v.contactPhone}</a> },
        { label: "Pickup address", span: 2, children: [v.address?.line1, v.address?.line2, v.address?.city, v.address?.state, v.address?.postalCode].filter(Boolean).join(", ") },
        { label: "Store URL", span: 2, children: <span className="mono">/{v.slug}</span> },
        { label: "Applied", children: dateLabel(v.createdAt, true) }, { label: "Approved", children: v.approvedAt ? dateLabel(v.approvedAt, true) : "—" },
        { label: "Courier pickup", children: v.courierPickupLocation || "Not registered" }, { label: "Last updated", children: dateLabel(v.updatedAt, true) },
      ]} />
      <article className="panel">
        <div className="panel-heading"><div><span>Owner account</span><h3>{owner?.name || owner?.email || "—"}</h3></div>{owner && <Link to={`/users/${owner.id}`}>Open account →</Link>}</div>
        {summary.isLoading ? <Skeleton active paragraph={{ rows: 2 }} /> : owner ? (
          <Descriptions size="small" column={2} items={[
            { label: "Sign-in email", children: owner.email }, { label: "Phone", children: owner.phone || "—" },
            { label: "Email", children: yes(owner.emailVerified, "Verified", "Not verified") }, { label: "Two-factor", children: yes(owner.mfaEnabled, "On", "Off — needed for payouts") },
            { label: "Account", children: <StatusTag value={owner.status} /> }, { label: "Last sign-in", children: owner.lastLoginAt ? dateLabel(owner.lastLoginAt, true) : "Never" },
          ]} />
        ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Owner account not found" />}
      </article>
    </Space>
  );
}

function Performance({ vendorId }: { vendorId: string }) {
  const summary = useQuery({ queryKey: ["vendor-summary", vendorId], queryFn: () => opsApi.vendorSummary(vendorId) });
  const s = summary.data;
  if (summary.isLoading) return <Skeleton active />;
  if (!s) return <Empty description="Performance data unavailable" />;
  return (
    <Space orientation="vertical" size="large" style={{ width: "100%" }}>
      <div className="metric-grid">
        <Metric label="Sales, last 30 days" value={money(s.sales.last30Days)} hint={`${s.sales.last30DaysOrders} orders`} />
        <Metric label="Delivered sales (all time)" value={money(s.sales.delivered)} />
        <Metric label="Commission earned" value={money(s.sales.commission)} />
        <Metric label="Vendor earnings (delivered)" value={money(s.sales.earnings)} hint="Before payouts" />
        <Metric label="Orders (all time)" value={s.orders.total} hint={s.orders.lastOrderAt ? `Last ${dateLabel(s.orders.lastOrderAt)}` : "No orders yet"} />
        <Metric label="Rating" value={s.rating.average !== null ? <span>{s.rating.average.toFixed(1)} <Rate disabled allowHalf value={s.rating.average} style={{ fontSize: 12 }} /></span> : "—"} hint={`${s.rating.reviews} reviews`} />
        <Metric label="Cancellation rate" value={<span className={s.orders.cancellationRate > 10 ? "text-danger" : ""}>{s.orders.cancellationRate}%</span>} />
        <Metric label="Return rate" value={<span className={s.orders.returnRate > 5 ? "text-danger" : ""}>{s.orders.returnRate}%</span>} />
        <Metric label="Late dispatch (90 days)" value={<span className={(s.orders.lateDispatchRate ?? 0) > 5 ? "text-danger" : ""}>{s.orders.lateDispatchRate ?? 0}% · {s.orders.lateDispatches90d ?? 0}</span>} />
      </div>
      <article className="panel">
        <div className="panel-heading"><div><span>Catalog</span><h3>Products by status</h3></div>{s.products.lowStock > 0 && <Tag color="orange">{s.products.lowStock} low on stock</Tag>}</div>
        {Object.keys(s.products.byStatus).length ? <Space wrap>{Object.entries(s.products.byStatus).map(([k, n]) => <Tag key={k}>{titleCase(k)}: <strong>{n}</strong></Tag>)}</Space> : <span className="modal-copy">No products listed yet.</span>}
      </article>
      <article className="panel">
        <div className="panel-heading"><div><span>Fulfilment</span><h3>Orders by status</h3></div></div>
        {Object.keys(s.orders.byStatus).length ? <Space wrap>{Object.entries(s.orders.byStatus).map(([k, n]) => <Tag key={k}>{titleCase(k)}: <strong>{n}</strong></Tag>)}</Space> : <span className="modal-copy">No orders yet.</span>}
      </article>
    </Space>
  );
}

function Products({ vendorId }: { vendorId: string }) {
  const query = useQuery({ queryKey: ["vendor-products", vendorId], queryFn: () => adminApi.products.list({ vendorId, limit: 8 }) });
  return (
    <>
      <Table<Product> size="small" rowKey="id" loading={query.isLoading} dataSource={query.data?.items} pagination={false} scroll={{ x: 560 }} locale={{ emptyText: "No products yet" }} columns={[
        { title: "Product", render: (_, p) => <div className="person-cell"><Avatar shape="square" src={p.images[0]?.url} /><span><strong>{p.name}</strong><small>{p.category?.name ?? ""}</small></span></div> },
        { title: "From", render: (_, p) => money(p.minPrice) },
        { title: "Stock", render: (_, p) => p.variants.reduce((n, x) => n + (x.stock || 0), 0) },
        { title: "Status", render: (_, p) => <StatusTag value={p.status} /> },
      ]} />
      <Link to={`/product/all_product?vendor=${vendorId}`}><Button style={{ marginTop: 12 }}>Open all {query.data?.total ?? ""} products</Button></Link>
    </>
  );
}

function Orders({ vendorId }: { vendorId: string }) {
  const query = useQuery({ queryKey: ["vendor-orders-admin", vendorId], queryFn: () => adminApi.orders.list({ vendorId, limit: 8 }) });
  return (
    <Table<Order> size="small" rowKey="id" loading={query.isLoading} dataSource={query.data?.items} pagination={false} scroll={{ x: 560 }} locale={{ emptyText: "No orders yet" }} columns={[
      { title: "Order", dataIndex: "orderNumber", render: (n: string) => <strong>{n}</strong> },
      { title: "Placed", render: (_, o) => dateLabel(o.placedAt ?? o.createdAt) },
      // Only this store's part of the order.
      { title: "This store", render: (_, o) => { const part = o.vendorOrders.find((x) => x.vendorId === vendorId); return part ? <span>{money(part.total)} <StatusTag value={part.status} /></span> : "—"; } },
      { title: "Payment", render: (_, o) => <StatusTag value={o.paymentStatus} /> },
    ]} />
  );
}

function Money({ v }: { v: VendorDetail }) {
  const client = useQueryClient(); const canManage = useCan("finance.view"); const canEdit = useCan("vendors.manage");
  const [rate, setRate] = useState<number | null>(null);
  const [details, setDetails] = useState<PayoutDetails | null>(null);
  const balance = useQuery({ queryKey: ["vendor-balance", v.id], queryFn: () => opsApi.vendorBalance(v.id), enabled: canManage, retry: false });
  const payouts = useQuery({ queryKey: ["payouts", { vendorId: v.id, limit: 5 }], queryFn: () => opsApi.payouts({ vendorId: v.id, limit: 5 }), enabled: canManage, retry: false });
  const commission = useMutation({ mutationFn: (r: number) => marketplaceApi.setCommission(v.id, r), onSuccess: () => { message.success("Commission updated"); setRate(null); client.invalidateQueries({ queryKey: ["vendor", v.id] }); client.invalidateQueries({ queryKey: ["vendors"] }); }, onError: (e) => message.error(getAuthError(e)) });
  const reveal = useMutation({ mutationFn: () => opsApi.payoutDetails(v.id), onSuccess: setDetails, onError: (e) => message.error(getAuthError(e)) });
  const cooling = v.bankAccountUpdatedAt && Date.now() - new Date(v.bankAccountUpdatedAt).getTime() < BANK_COOLDOWN_MS;
  return (
    <Space orientation="vertical" size="large" style={{ width: "100%" }}>
      <article className="panel">
        <div className="panel-heading"><div><span>Agreement</span><h3>Commission {v.commissionRate}%</h3></div></div>
        {canEdit ? <Space><InputNumber min={0} max={100} step={0.5} precision={2} value={rate ?? Number(v.commissionRate)} onChange={(x) => setRate(x)} addonAfter="%" /><Button type="primary" disabled={rate === null || rate === Number(v.commissionRate)} loading={commission.isPending} onClick={() => rate !== null && commission.mutate(rate)}>Save</Button></Space> : <p className="modal-copy">Only admins can change commission.</p>}
        <p className="modal-copy" style={{ marginTop: 8 }}>Applies to new orders. Orders already placed keep the rate they were placed with.</p>
      </article>
      <VendorRouteCard vendorId={v.id} />
      {!canManage ? <Alert type="info" showIcon message="Balances and payouts need finance access." /> : (
        <>
          <article className="panel">
            <div className="panel-heading"><div><span>Ledger</span><h3>Balance</h3></div><Link to={`/finance?vendor=${v.id}`}>Open ledger →</Link></div>
            {balance.data ? <div className="metric-grid"><Metric label="Available" value={money(balance.data.available)} /><Metric label="On hold" value={money(balance.data.onHold)} hint={`${balance.data.holdDays}-day return window`} /><Metric label="Total" value={money(balance.data.total)} /></div> : <p className="modal-copy">{balance.isError ? getAuthError(balance.error) : "Loading…"}</p>}
          </article>
          <article className="panel">
            <div className="panel-heading"><div><span>Bank</span><h3>Payout account</h3></div>{cooling && <Tooltip title="Payouts are paused for 48 hours after a bank change"><Tag color="orange">Recently changed</Tag></Tooltip>}</div>
            <Descriptions size="small" column={2} items={[{ label: "Account", children: v.bankAccountLast4 ? `•••• ${v.bankAccountLast4}` : "Not added" }, { label: "Last changed", children: v.bankAccountUpdatedAt ? dateLabel(v.bankAccountUpdatedAt, true) : "—" }, { label: "GSTIN", children: v.gstin || "—" }]} />
            {details ? (
              <Descriptions bordered size="small" column={1} style={{ marginTop: 12 }} items={[
                { label: "Account holder", children: details.bankAccount?.accountHolderName ?? "—" }, { label: "Account number", children: details.bankAccount?.accountNumber ?? "—" },
                { label: "IFSC", children: details.bankAccount?.ifsc ?? "—" }, { label: "Bank", children: details.bankAccount?.bankName ?? "—" }, { label: "PAN", children: details.pan ?? "—" },
              ]} />
            ) : <Button style={{ marginTop: 12 }} icon={<FiEye />} loading={reveal.isPending} onClick={() => Modal.confirm({ title: "Reveal bank and PAN details?", content: "Needs two-factor sign-in. This access is recorded in the audit log.", okText: "Reveal", onOk: () => reveal.mutateAsync() })}>Reveal bank & PAN</Button>}
          </article>
          <article className="panel">
            <div className="panel-heading"><div><span>Recent</span><h3>Payouts</h3></div><Link to={`/finance?vendor=${v.id}`}>All payouts →</Link></div>
            <Table size="small" rowKey="id" loading={payouts.isLoading} dataSource={payouts.data?.items} pagination={false} locale={{ emptyText: payouts.isError ? getAuthError(payouts.error) : "No payouts yet" }} columns={[
              { title: "Created", render: (_, p) => dateLabel(p.createdAt) }, { title: "Amount", render: (_, p) => money(p.amount) }, { title: "Status", render: (_, p) => <StatusTag value={p.status} /> },
            ]} />
          </article>
        </>
      )}
    </Space>
  );
}

function Activity({ vendorId }: { vendorId: string }) {
  const log = useQuery({ queryKey: ["audit", "vendor", vendorId], queryFn: () => opsApi.audit({ entityId: vendorId, limit: 20 }) });
  return (
    <Table size="small" rowKey="id" loading={log.isLoading} dataSource={log.data?.items} pagination={false} locale={{ emptyText: "No recorded activity" }} columns={[
      { title: "When", render: (_, e) => dateLabel(e.createdAt, true) },
      { title: "Action", render: (_, e) => <Tag>{e.action}</Tag> },
      { title: "By", render: (_, e) => e.actorEmail ?? (e.actorRole ? titleCase(e.actorRole) : "System") },
    ]} />
  );
}

export default function VendorDrawer({ vendorId, onClose, onDecide }: { vendorId: string | null; onClose: () => void; onDecide: (d: Decision) => void }) {
  const client = useQueryClient(); const canManage = useCan("vendors.manage"); const canKyc = useCan("vendors.kyc"); const canFeature = useCan("settings.manage", "vendors.manage");
  const feature = useMutation({ mutationFn: (isFeatured: boolean) => siteApi.setFeatured(vendorId!, { isFeatured }), onSuccess: (_, f) => { message.success(f ? "Shown in featured stores" : "Removed from featured stores"); client.invalidateQueries({ queryKey: ["vendor", vendorId] }); }, onError: (e) => message.error(getAuthError(e)) });
  const superAdmin = useSelector((s: RootState) => s.auth_slice.value.role) === "superadmin";
  const [tab, setTab] = useState("overview");
  const vendor = useQuery({ queryKey: ["vendor", vendorId], queryFn: () => opsApi.vendor(vendorId!), enabled: Boolean(vendorId) });
  const summary = useQuery({ queryKey: ["vendor-summary", vendorId], queryFn: () => opsApi.vendorSummary(vendorId!), enabled: Boolean(vendorId) });
  const approve = useMutation({ mutationFn: () => marketplaceApi.approveVendor(vendorId!), onSuccess: () => { message.success("Store approved"); client.invalidateQueries({ queryKey: ["vendor"] }); client.invalidateQueries({ queryKey: ["vendors"] }); client.invalidateQueries({ queryKey: ["vendor-stats"] }); }, onError: (e) => message.error(getAuthError(e)) });
  const v = vendor.data;
  const activeProducts = summary.data?.products.byStatus.active ?? 0;
  const onboarding = v ? [
    { label: "Application approved", done: v.status === "approved" },
    { label: "Logo uploaded", done: Boolean(v.logoUrl) },
    { label: "Store description", done: Boolean(v.description) },
    { label: "Bank account added", done: Boolean(v.bankAccountLast4) },
    { label: "GSTIN on file", done: Boolean(v.gstin) },
    { label: "KYC documents verified", done: v.kycStatus === "verified" },
    { label: "First product live", done: activeProducts > 0 },
    { label: "Owner uses two-factor sign-in", done: Boolean(summary.data?.owner?.mfaEnabled) },
  ] : [];

  return (
    <Drawer size={780} open={Boolean(vendorId)} onClose={() => { setTab("overview"); onClose(); }} destroyOnHidden
      title={v ? <div className="person-cell"><Avatar size={40} shape="square" src={v.logoUrl} icon={<FiShoppingBag />} /><span><strong>{v.storeName}</strong><small>{v.contactEmail}</small></span></div> : "Vendor"}
      extra={v && <Space>{v.kycStatus && <KycTag status={v.kycStatus} />}<StatusTag value={v.status} />{PROJECT.storefrontUrl && v.status === "approved" && <Button size="small" icon={<FiExternalLink />} href={`${PROJECT.storefrontUrl}/store/${v.slug}`} target="_blank">Shop page</Button>}</Space>}
      footer={v && canManage && (
        <Space wrap>
          {v.status !== "approved" && <Button type="primary" icon={<FiShield />} loading={approve.isPending} onClick={() => approve.mutate()}>{v.status === "pending" ? "Approve store" : "Reinstate store"}</Button>}
          {v.status === "pending" && <Button danger onClick={() => onDecide({ vendor: v, action: "reject" })}>Reject application</Button>}
          {v.status === "approved" && <Button danger onClick={() => onDecide({ vendor: v, action: "suspend" })}>Suspend store</Button>}
          {v.status === "approved" && canFeature && <Space><Switch checked={Boolean(v.isFeatured)} loading={feature.isPending} onChange={(f) => feature.mutate(f)} /><span>Featured store</span></Space>}
        </Space>
      )}>
      {vendor.isLoading || !v ? <Skeleton active paragraph={{ rows: 10 }} /> : (
        <>
          {v.bannerUrl && <div className="vendor-banner" style={{ backgroundImage: `url(${v.bannerUrl})` }} />}
          {v.description && <p className="modal-copy">{v.description}</p>}
          <Tabs activeKey={tab} onChange={setTab} items={[
            { key: "overview", label: "Overview", children: <Overview v={v} onboarding={onboarding} /> },
            { key: "performance", label: "Performance", children: <Performance vendorId={v.id} /> },
            { key: "products", label: `Products${summary.data ? ` (${Object.values(summary.data.products.byStatus).reduce((a, b) => a + b, 0)})` : ""}`, children: <Products vendorId={v.id} /> },
            { key: "orders", label: `Orders${summary.data ? ` (${summary.data.orders.total})` : ""}`, children: <Orders vendorId={v.id} /> },
            { key: "money", label: "Money", children: <Money v={v} /> },
            ...(canKyc || canManage ? [{ key: "kyc", label: "KYC & agreement", children: <Space orientation="vertical" size="large" style={{ width: "100%" }}><AdminKycPanel vendorId={v.id} canReview={canKyc} /><AgreementHistory vendorId={v.id} /></Space> }] : []),
            { key: "shop", label: "Shop banners", children: <ShopBanners vendorId={v.id} /> },
            ...(superAdmin ? [{ key: "activity", label: "Activity", children: <Activity vendorId={v.id} /> }] : []),
          ]} />
        </>
      )}
    </Drawer>
  );
}

type AcceptanceRow = Awaited<ReturnType<typeof agreementApi.vendor>>[number];

/** Which seller agreement versions this store accepted, when and from where. */
function AgreementHistory({ vendorId }: { vendorId: string }) {
  const q = useQuery({ queryKey: ["vendor-agreement", vendorId], queryFn: () => agreementApi.vendor(vendorId) });
  return <div>
    <h4>Seller agreement</h4>
    {q.data && !q.data.length ? <Alert type="warning" showIcon message="This store has not accepted any seller agreement yet" /> :
      <Table size="small" rowKey="version" pagination={false} dataSource={q.data ?? []} columns={[
        { title: "Version", dataIndex: "version", width: 80 },
        { title: "Title", dataIndex: "title" },
        { title: "Accepted", render: (_: unknown, a: AcceptanceRow) => dateLabel(a.acceptedAt, true) },
        { title: "IP", render: (_: unknown, a: AcceptanceRow) => a.ip ?? "—" },
      ]} />}
  </div>;
}

/** The seller's shop banners; staff can hide one that breaks the rules (the seller sees the reason). */
function ShopBanners({ vendorId }: { vendorId: string }) {
  const client = useQueryClient(); const canHide = useCan("content.moderate", "vendors.manage");
  const q = useQuery({ queryKey: ["vendor-banners", vendorId], queryFn: () => storefrontApi.adminBanners(vendorId) });
  const hide = useMutation({
    mutationFn: ({ b, reason }: { b: StoreBanner; reason?: string }) => storefrontApi.hideBanner(b.id, !b.hiddenByAdmin, reason),
    onSuccess: () => { message.success("Updated"); client.invalidateQueries({ queryKey: ["vendor-banners", vendorId] }); }, onError: (e) => message.error(getAuthError(e)),
  });
  const ask = (b: StoreBanner) => {
    let reason = "";
    Modal.confirm({ title: "Hide this banner from the shop?", content: <textarea style={{ width: "100%" }} rows={3} maxLength={300} placeholder="Reason shown to the seller, e.g. Discount claim not true" onChange={(e) => { reason = e.target.value; }} />, okText: "Hide", okButtonProps: { danger: true }, onOk: () => hide.mutateAsync({ b, reason: reason.trim() || undefined }) });
  };
  return <Table size="small" rowKey="id" loading={q.isLoading} dataSource={q.data ?? []} pagination={false} locale={{ emptyText: <Empty description="This shop has no banners" /> }} columns={[
    { title: "Banner", render: (_: unknown, b: StoreBanner) => <div className="person-cell"><img src={b.imageUrl} alt="" style={{ width: 120, height: 40, objectFit: "cover", borderRadius: 8 }} /><span><strong>{b.title || "Untitled"}</strong><small>{b.subtitle}</small></span></div> },
    { title: "Links to", render: (_: unknown, b: StoreBanner) => <small className="modal-copy">{b.link ?? "—"}</small> },
    { title: "Status", render: (_: unknown, b: StoreBanner) => b.hiddenByAdmin ? <Tag color="red">Hidden</Tag> : b.isActive ? <Tag color="green">On</Tag> : <Tag>Off</Tag> },
    { title: "", render: (_: unknown, b: StoreBanner) => canHide && <Button size="small" danger={!b.hiddenByAdmin} onClick={() => (b.hiddenByAdmin ? hide.mutate({ b }) : ask(b))}>{b.hiddenByAdmin ? "Show again" : "Hide"}</Button> },
  ]} />;
}

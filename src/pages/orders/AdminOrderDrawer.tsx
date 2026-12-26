import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Alert, Button, Card, Descriptions, Drawer, Empty, Input, Modal, Progress, Skeleton, Space, Table, Tabs, Tag, Tooltip, message } from "../../ui";
import { riskApi } from "../../api/operations";
import { FiAlertTriangle, FiCopy, FiMail, FiRefreshCw, FiUser } from "react-icons/fi";
import { FiFileText } from "react-icons/fi";
import { invoiceUrl } from "../../api/commerce";
import { adminApi, dateLabel, money, titleCase, type PaymentRecord, type StatusUpdate, type VendorOrder } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { StatusTag } from "../../components/ui";
import { useCan } from "../../components/roles";
import { AddressBlock, FlowSteps, History, ItemsTable, StatusModal } from "./orderParts";
import CancelItems, { ItemCancellationHistory } from "./CancelItems";
import { isOverdue, nextStatuses } from "./orderStatus";

const copy = (text: string) => navigator.clipboard.writeText(text).then(() => message.success("Copied"));

export default function AdminOrderDrawer({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  const client = useQueryClient(); const canManage = useCan("orders.manage", "refunds.manage");
  const [target, setTarget] = useState<VendorOrder | null>(null); const [tab, setTab] = useState("summary");
  const query = useQuery({ queryKey: ["order", orderId], queryFn: () => adminApi.orders.get(orderId!), enabled: Boolean(orderId) });
  const refresh = () => ["order", "orders", "order-stats", "dashboard"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const setStatus = useMutation({ mutationFn: ({ id, data }: { id: string; data: StatusUpdate }) => adminApi.orders.setStatus(id, data), onSuccess: () => { message.success("Status updated"); setTarget(null); refresh(); }, onError: (e) => message.error(getAuthError(e)) });
  const [cancelNote, setCancelNote] = useState<string | null>(null);
  const review = useMutation({
    mutationFn: ({ decision, note }: { decision: "approve" | "cancel"; note?: string }) => riskApi.review(orderId!, decision, note),
    onSuccess: (_, d) => { message.success(d.decision === "approve" ? "Order released to the sellers" : "Order cancelled"); setCancelNote(null); refresh(); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const refund = useMutation({ mutationFn: adminApi.orders.retryRefund, onSuccess: () => { message.success("Refund sent to the payment gateway again"); refresh(); }, onError: (e) => message.error(getAuthError(e)) });
  const o = query.data;
  const parts = o?.vendorOrders ?? [];
  const delivered = parts.filter((v) => v.status === "delivered").length;
  const active = parts.filter((v) => v.status !== "cancelled").length;
  const storeName = (id: string) => parts.find((v) => v.id === id)?.vendor?.storeName;
  const commission = parts.reduce((n, v) => n + (v.status === "cancelled" ? 0 : v.commissionAmount), 0);
  const customerName = o?.user ? [o.user.firstName, o.user.lastName].filter(Boolean).join(" ") : o?.shippingAddress?.fullName;
  const problems = parts.filter((v) => v.refundStatus === "failed" || isOverdue(v.status, v.createdAt));

  return (
    <Drawer size={860} open={Boolean(orderId)} onClose={() => { setTab("summary"); onClose(); }} destroyOnHidden
      title={o ? <span>Order {o.orderNumber} <Tooltip title="Copy order number"><Button size="small" type="text" icon={<FiCopy />} onClick={() => copy(o.orderNumber)} /></Tooltip></span> : "Order"}
      extra={o && <Space><StatusTag value={o.status} /><StatusTag value={o.paymentStatus} /></Space>}>
      {query.isLoading ? <Skeleton active paragraph={{ rows: 12 }} /> : !o ? <Empty description="Order not found" /> : (
        <>
          {(o.riskScore ?? 0) >= 40 && !o.riskReviewedAt && <Alert className="page-alert" type={(o.riskScore ?? 0) >= 70 && o.paymentMethod === "cod" ? "error" : "warning"} showIcon
            message={`Fraud check: risk ${o.riskScore}/100${(o.riskScore ?? 0) >= 70 && o.paymentMethod === "cod" ? " — on hold, sellers can't see it yet" : ""}`}
            description={<Space orientation="vertical"><span>{(o.riskReasons ?? []).join(" · ")}</span>{canManage && <Space wrap>
              <Button type="primary" size="small" loading={review.isPending} onClick={() => review.mutate({ decision: "approve" })}>Looks fine: release</Button>
              <Button danger size="small" onClick={() => setCancelNote("")}>Cancel order…</Button>
            </Space>}</Space>} />}
          <Modal open={cancelNote !== null} title="Cancel this order as suspicious?" okText="Cancel order" okButtonProps={{ danger: true, disabled: (cancelNote ?? "").trim().length < 5 }} confirmLoading={review.isPending}
            onCancel={() => setCancelNote(null)} onOk={() => review.mutate({ decision: "cancel", note: cancelNote!.trim() })}>
            <Input.TextArea rows={3} maxLength={500} value={cancelNote ?? ""} onChange={(e) => setCancelNote(e.target.value)} placeholder="Shown to the customer, e.g. We could not verify this order. Please contact support." />
          </Modal>
          {problems.length > 0 && <Alert className="page-alert" type="warning" showIcon icon={<FiAlertTriangle />} message="Needs attention" description={problems.map((v) => `${v.vendor?.storeName ?? "A seller"}: ${v.refundStatus === "failed" ? "refund failed — retry it under Shipments" : "waiting on the seller for more than 48 hours"}`).join(" · ")} />}
          <div className="metric-grid" style={{ marginBottom: 14 }}>
            <div className="metric"><span>Grand total</span><strong>{money(o.grandTotal)}</strong><small>{o.paymentMethod === "cod" ? "Cash on delivery" : "Paid online"}</small></div>
            <div className="metric"><span>Delivered</span><strong>{delivered} of {active}</strong><Progress percent={active ? Math.round((delivered / active) * 100) : 0} size="small" showInfo={false} /></div>
            <div className="metric"><span>Marketplace commission</span><strong>{money(commission)}</strong><small>Excludes cancelled parts</small></div>
            <div className="metric"><span>Customer</span><strong>{o.customerOrders ?? "—"} orders</strong><small>{o.customerOrders === 1 ? "First order" : "Repeat customer"}</small></div>
          </div>
          <Tabs activeKey={tab} onChange={setTab} items={[
            {
              key: "summary", label: "Summary", children: (
                <Space orientation="vertical" size="large" style={{ width: "100%" }}>
                  <Descriptions bordered size="small" column={2} items={[
                    { label: "Customer", children: customerName || "—" },
                    { label: "Email", children: <a href={`mailto:${o.contactEmail}?subject=${encodeURIComponent(`Your order ${o.orderNumber}`)}`}>{o.contactEmail}</a> },
                    { label: "Placed", children: dateLabel(o.placedAt ?? o.createdAt, true) },
                    { label: "Payment", children: <span>{o.paymentMethod === "cod" ? "Cash on delivery" : "Razorpay"} · <StatusTag value={o.paymentStatus} /></span> },
                    ...(o.status === "pending_payment" && o.paymentDueAt ? [{ label: "Payment due", span: 2, children: `${dateLabel(o.paymentDueAt, true)} — the order is cancelled automatically if unpaid` }] : []),
                    { label: "Ship to", span: 2, children: <AddressBlock address={o.shippingAddress} /> },
                    ...(o.notes ? [{ label: "Customer note", span: 2, children: o.notes }] : []),
                  ]} />
                  <Descriptions bordered size="small" column={1} title="Charges" items={[
                    { label: "Items subtotal", children: money(o.subtotal) },
                    { label: "Discount", children: o.discountTotal ? <span>− {money(o.discountTotal)}{o.couponCode && <Tag style={{ marginLeft: 8 }}>{o.couponCode}</Tag>}</span> : "—" },
                    { label: "Tax", children: money(o.taxTotal) },
                    { label: "Shipping", children: o.shippingTotal ? money(o.shippingTotal) : "Free" },
                    { label: "Grand total", children: <strong>{money(o.grandTotal)}</strong> },
                  ]} />
                  <Space wrap>
                    {o.user && <Link to={`/users/${o.user.id}`}><Button icon={<FiUser />}>Customer profile</Button></Link>}
                    <Button icon={<FiMail />} href={`mailto:${o.contactEmail}?subject=${encodeURIComponent(`Your order ${o.orderNumber}`)}`}>Email customer</Button>
                  </Space>
                </Space>
              ),
            },
            {
              key: "shipments", label: `Shipments (${parts.length})`, children: (
                <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
                  {parts.map((vo) => (
                    <Card key={vo.id} size="small" title={<Space wrap><Link to={`/vendors?id=${vo.vendorId}`}>{vo.vendor?.storeName ?? "Seller"}</Link><small>#{vo.vendorOrderNumber}</small><StatusTag value={vo.status} />{isOverdue(vo.status, vo.createdAt) && <Tag color="red">Overdue</Tag>}</Space>}
                      extra={<Space>
                        {["shipped", "out_for_delivery", "delivered", "returned"].includes(vo.status) && <Tooltip title="GST tax invoice"><Button size="small" icon={<FiFileText />} href={invoiceUrl(vo.id, "admin")} target="_blank" aria-label="Open GST invoice" /></Tooltip>}
                        {canManage && <>{vo.refundStatus === "failed" && <Button size="small" icon={<FiRefreshCw />} loading={refund.isPending && refund.variables === vo.id} onClick={() => refund.mutate(vo.id)}>Retry refund</Button>}
                        <CancelItems size="small" as="admin" vendorOrderId={vo.id} status={vo.status} items={vo.items ?? []} onDone={refresh} />
                        <Button size="small" type="primary" disabled={!nextStatuses(vo.status, false).length} onClick={() => setTarget(vo)}>Update status</Button></>}
                      </Space>}>
                      <FlowSteps status={vo.status} />
                      <ItemsTable items={vo.items} />
                      <ItemCancellationHistory vendorOrderId={vo.id} canRetry={canManage} />
                      <Descriptions size="small" column={3} style={{ marginTop: 12 }} items={[
                        { label: "Seller total", children: money(vo.total) },
                        { label: `Commission (${vo.commissionRate}%)`, children: money(vo.commissionAmount) },
                        { label: "Seller earns", children: money(vo.vendorEarning) },
                        ...(vo.trackingNumber ? [{ label: "Tracking", children: `${vo.carrier ?? ""} ${vo.trackingNumber}` }] : []),
                        ...(vo.deliveredAt ? [{ label: "Delivered", children: dateLabel(vo.deliveredAt, true) }] : []),
                        ...(vo.refundStatus !== "none" ? [{ label: "Refund", children: <span>{money(vo.refundAmount)} <StatusTag value={vo.refundStatus} /></span> }] : []),
                        ...(vo.cancelReason ? [{ label: "Cancel reason", children: vo.cancelReason }] : []),
                      ]} />
                    </Card>
                  ))}
                </Space>
              ),
            },
            {
              key: "payments", label: `Payments (${o.payments?.length ?? 0})`, children: (
                <Table<PaymentRecord> size="small" rowKey="id" dataSource={o.payments} pagination={false} scroll={{ x: 620 }}
                  locale={{ emptyText: o.paymentMethod === "cod" ? "Cash on delivery — collected by the courier" : "No payment attempts yet" }}
                  columns={[
                    { title: "Started", render: (_, p) => dateLabel(p.createdAt, true) },
                    { title: "Gateway order", render: (_, p) => <span className="mono">{p.providerOrderId}</span> },
                    { title: "Payment ID", render: (_, p) => (p.providerPaymentId ? <span className="mono">{p.providerPaymentId}</span> : "—") },
                    { title: "Amount", render: (_, p) => money(p.amount) },
                    { title: "Result", render: (_, p) => <span><StatusTag value={p.status === "captured" ? "paid" : p.status === "created" ? "pending" : "failed"} />{p.failureReason && <><br /><small>{p.failureReason}</small></>}</span> },
                  ]} />
              ),
            },
            { key: "timeline", label: "Timeline", children: o.history?.length ? <History events={o.history} storeName={storeName} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No status changes yet" /> },
          ]} />
        </>
      )}
      <StatusModal vendor={false} target={target && { id: target.id, status: target.status, label: `${target.vendor?.storeName ?? ""} #${target.vendorOrderNumber}`, deliveryMode: target.deliveryMode }} onClose={() => setTarget(null)} loading={setStatus.isPending} onSubmit={(id, data) => setStatus.mutate({ id, data })} />
    </Drawer>
  );
}

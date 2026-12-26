import { Link } from "react-router-dom";
import { FiFileText } from "react-icons/fi";
import { invoiceUrl } from "../../api/commerce";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Descriptions, Drawer, Empty, Skeleton, Space, message } from "../../ui";
import { dateLabel, money, titleCase, vendorApi, type StatusUpdate } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import ShipmentPanel from "../../components/ShipmentPanel";
import { StatusTag } from "../../components/ui";
import { AddressBlock, FlowSteps, History, ItemsTable, StatusModal } from "./orderParts";
import CancelItems from "./CancelItems";
import { hasCustomization, isOverdue, nextStatuses } from "./orderStatus";

export default function VendorOrderDrawer({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  const client = useQueryClient(); const [updating, setUpdating] = useState(false);
  const query = useQuery({ queryKey: ["vendor-order", orderId], queryFn: () => vendorApi.orders.get(orderId!), enabled: Boolean(orderId) });
  const setStatus = useMutation({
    mutationFn: (data: StatusUpdate) => vendorApi.orders.setStatus(orderId!, data),
    onSuccess: () => { message.success("Status updated"); setUpdating(false); ["vendor-order", "orders", "vendor-order-stats", "dashboard"].forEach((k) => client.invalidateQueries({ queryKey: [k] })); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const o = query.data;
  const next = o ? nextStatuses(o.status, true) : [];
  return (
    <Drawer size={780} open={Boolean(orderId)} onClose={onClose} destroyOnHidden title={o ? `Order ${o.orderNumber}` : "Order"}
      extra={o && <Space><StatusTag value={o.status} />{["shipped", "out_for_delivery", "delivered", "returned"].includes(o.status) && <Button icon={<FiFileText />} href={invoiceUrl(o.id, "vendor")} target="_blank">Invoice</Button>}<CancelItems as="vendor" vendorOrderId={o.id} status={o.status} items={o.items ?? []} onDone={() => ["vendor-order", "orders", "vendor-order-stats", "dashboard"].forEach((k) => client.invalidateQueries({ queryKey: [k] }))} /><Button type="primary" disabled={!next.length} onClick={() => setUpdating(true)}>{o.status === "pending" ? "Confirm order" : "Update status"}</Button></Space>}>
      {query.isLoading ? <Skeleton active paragraph={{ rows: 10 }} /> : !o ? <Empty description="Order not found" /> : (
        <Space orientation="vertical" size="large" style={{ width: "100%" }}>
          {isOverdue(o.status, o.createdAt) && <Alert type="warning" showIcon message="This order has waited more than 48 hours" description="Confirm and ship it soon, or cancel it with a reason so the customer is refunded." />}
          {hasCustomization(o.items) && ["pending", "confirmed"].includes(o.status) && <Alert type="warning" showIcon message="Made-to-order items" description={<span>Check the customer&apos;s customization details and reference files below before you make it. Questions? Reply in <Link to="/messages">Messages</Link> if they&apos;ve chatted with you.</span>} />}
          <FlowSteps status={o.status} />
          <Descriptions bordered size="small" column={2} items={[
            { label: "Your reference", children: `#${o.vendorOrderNumber}` }, { label: "Placed", children: dateLabel(o.placedAt ?? o.createdAt, true) },
            { label: "Payment", children: `${o.paymentMethod === "cod" ? "Cash on delivery" : "Paid online"} · ${titleCase(o.paymentStatus)}` }, { label: "Order total", children: money(o.total) },
            { label: `Commission (${o.commissionRate}%)`, children: money(o.commissionAmount) }, { label: "You earn", children: <strong>{money(o.vendorEarning)}</strong> },
            ...(o.trackingNumber ? [{ label: "Tracking", span: 2, children: `${o.carrier ?? ""} ${o.trackingNumber}` }] : []),
            { label: "Ship to", span: 2, children: <AddressBlock address={o.shippingAddress} /> },
            ...(o.notes ? [{ label: "Customer note", span: 2, children: o.notes }] : []),
          ]} />
          <ItemsTable items={o.items} />
          {o.deliveryMode === "local" ? <Alert type="info" showIcon message="Local delivery" description={<span>This package has a local-only product, so it is delivered by your rider or a marketplace rider, not a courier. <Link to="/delivery">Assign a rider</Link>, then mark it Shipped when it leaves and Delivered on hand-over.</span>} /> : <ShipmentPanel vendorOrderId={o.id} status={o.status} />}
          <History events={o.history} />
        </Space>
      )}
      <StatusModal vendor target={updating && o ? { id: o.id, status: o.status, label: `#${o.vendorOrderNumber}`, deliveryMode: o.deliveryMode } : null} onClose={() => setUpdating(false)} loading={setStatus.isPending} onSubmit={(_, data) => setStatus.mutate(data)} />
    </Drawer>
  );
}

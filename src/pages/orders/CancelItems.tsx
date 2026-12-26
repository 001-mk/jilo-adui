import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Input, InputNumber, Modal, Table, Tag, message } from "../../ui";
import { useState } from "react";
import { FiScissors } from "react-icons/fi";
import { apiGet, apiPost, getAuthError } from "../../api/auth";
import { dateLabel, money } from "../../api/admin";

type Line = { id: string; productName: string; variantTitle: string; quantity: number; lineTotal: number };
type Result = { cancelledPackage: boolean; amount?: number; refundStatus: string | null };

/** Statuses before packing is finished; the API also refuses once a courier shipment is booked. */
const OPEN = new Set(["pending", "confirmed", "processing"]);

/**
 * Cancel some units of a package (e.g. one item is out of stock) while the rest still ships.
 * Stock goes back, the customer is refunded for those units (or pays less on delivery) and the seller's
 * earning is reduced. Cancelling every unit cancels the package.
 */
export default function CancelItems({ as, vendorOrderId, status, items, onDone, size }: { as: "admin" | "vendor"; vendorOrderId: string; status: string; items: Line[]; onDone: () => void; size?: "small" }) {
  const [open, setOpen] = useState(false);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState("");
  const live = items.filter((i) => i.quantity > 0);
  const chosen = Object.entries(qty).filter(([, q]) => q > 0).map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
  const estimate = chosen.reduce((s, c) => { const l = live.find((i) => i.id === c.orderItemId); return s + (l ? Math.round((l.lineTotal * c.quantity) / l.quantity) : 0); }, 0);
  const everything = live.length > 0 && live.every((l) => (qty[l.id] ?? 0) >= l.quantity);
  const close = () => { setOpen(false); setQty({}); setReason(""); };
  const run = useMutation({
    mutationFn: () => apiPost<Result>(as === "admin" ? `/admin/vendor-orders/${vendorOrderId}/cancel-items` : `/vendor/orders/${vendorOrderId}/cancel-items`, { items: chosen, reason: reason.trim() }),
    onSuccess: (r) => {
      if (r.cancelledPackage) message.success("Every item was cancelled, so the package was cancelled");
      else if (r.refundStatus === "failed") message.warning(`Items cancelled, but the ${money(r.amount ?? 0)} refund failed. Retry it from the order.`);
      else message.success(`Items cancelled${r.refundStatus === "processed" || r.refundStatus === "pending" ? `, ${money(r.amount ?? 0)} refunded` : ""}`);
      close(); onDone();
    },
    onError: (e) => message.error(getAuthError(e)),
  });
  if (!OPEN.has(status) || !live.length || (live.length === 1 && live[0]!.quantity === 1)) return null;
  return <>
    <Button size={size} icon={<FiScissors />} onClick={() => setOpen(true)}>Cancel items…</Button>
    <Modal open={open} width={620} title="Cancel some items" okText={everything ? "Cancel whole package" : "Cancel selected items"} okButtonProps={{ danger: true, disabled: !chosen.length || reason.trim().length < 3 }} confirmLoading={run.isPending} onCancel={close} onOk={() => run.mutate()} destroyOnHidden>
      <p className="modal-copy">The rest of the package still ships. Stock goes back on sale, the customer is refunded for these units (or pays less on cash on delivery) and the seller&apos;s earning is reduced. Shipping isn&apos;t refunded while part of the package ships.</p>
      <Table<Line> size="small" rowKey="id" pagination={false} dataSource={live} columns={[
        { title: "Item", render: (_, l) => <><strong>{l.productName}</strong><div><small>{l.variantTitle}</small></div></> },
        { title: "In package", align: "right", dataIndex: "quantity" },
        { title: "Cancel", align: "right", render: (_, l) => <InputNumber size="small" min={0} max={l.quantity} precision={0} value={qty[l.id] ?? 0} onChange={(v) => setQty((q) => ({ ...q, [l.id]: Number(v ?? 0) }))} aria-label={`Units of ${l.productName} to cancel`} /> },
      ]} />
      {chosen.length > 0 && <Alert style={{ margin: "12px 0" }} type={everything ? "warning" : "info"} showIcon message={everything ? "That's every item: the whole package will be cancelled and refunded." : `About ${money(estimate)} comes off this package.`} />}
      <Input.TextArea rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, shown to the customer (e.g. Out of stock in this size)" />
    </Modal>
  </>;
}

type Cancellation = { id: string; items: { quantity: number; productName: string; variantTitle: string; amount: number }[]; amount: string | number; refundStatus: "none" | "pending" | "processed" | "failed" | "superseded"; reason: string; actorRole: string; createdAt: string };
const REFUND: Record<Cancellation["refundStatus"], [string, string]> = { none: ["No refund needed", "default"], pending: ["Refund pending", "blue"], processed: ["Refunded", "green"], failed: ["Refund failed", "red"], superseded: ["Covered by package refund", "default"] };

/** Item cancellations on a package, with a retry for a failed refund (staff only). */
export function ItemCancellationHistory({ vendorOrderId, canRetry }: { vendorOrderId: string; canRetry: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["item-cancellations", vendorOrderId], queryFn: () => apiGet<Cancellation[]>(`/admin/vendor-orders/${vendorOrderId}/item-cancellations`) });
  const retry = useMutation({
    mutationFn: (id: string) => apiPost<{ refundStatus: string }>(`/admin/item-cancellations/${id}/retry-refund`),
    onSuccess: (r) => { (r.refundStatus === "failed" ? message.error : message.success)(r.refundStatus === "failed" ? "The refund failed again; check System health" : "Refund sent"); qc.invalidateQueries({ queryKey: ["item-cancellations", vendorOrderId] }); qc.invalidateQueries({ queryKey: ["order"] }); },
    onError: (e) => message.error(getAuthError(e)),
  });
  if (!q.data?.length) return null;
  return <div style={{ marginTop: 8 }}>
    <small className="modal-copy">Items cancelled before shipping</small>
    <Table<Cancellation> size="small" rowKey="id" pagination={false} dataSource={q.data} columns={[
      { title: "When", render: (_, c) => <><div>{dateLabel(c.createdAt, true)}</div><small>by {c.actorRole}</small></> },
      { title: "Items", render: (_, c) => <><div>{c.items.map((i) => `${i.quantity} × ${i.productName}`).join(", ")}</div><small className="modal-copy">{c.reason}</small></> },
      { title: "Amount", align: "right", render: (_, c) => money(Number(c.amount)) },
      { title: "Refund", render: (_, c) => <><Tag color={REFUND[c.refundStatus][1]}>{REFUND[c.refundStatus][0]}</Tag>{canRetry && c.refundStatus === "failed" && <Button size="small" loading={retry.isPending && retry.variables === c.id} onClick={() => retry.mutate(c.id)}>Retry</Button>}</> },
    ]} />
  </div>;
}

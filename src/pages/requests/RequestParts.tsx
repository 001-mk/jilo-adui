import { Descriptions, Space, Tag, Timeline } from "../../ui";
import { dateLabel, money } from "../../api/admin";
import { VR_STATUS, VR_TYPES, type VendorRequestDetail } from "../../api/requests";

const ADDRESS = (a: unknown) => {
  const x = (a ?? {}) as Record<string, string>;
  return [x.line1, x.line2, x.city, x.state, x.postalCode].filter(Boolean).join(", ");
};
const FIELD_LABELS: Record<string, string> = {
  storeName: "Business / store name", address: "Pickup address", gstin: "GSTIN", courierPickupLocation: "Courier pickup location",
  rate: "GST rate (%)", hsn: "HSN", categoryId: "Category", attributeKey: "Attribute", value: "New value", unit: "Unit",
  requestedRate: "Requested commission (%)", amount: "Amount", vendorOrderId: "Order", payoutId: "Payout",
};
const show = (k: string, v: unknown) => (k === "address" ? ADDRESS(v) : k === "amount" ? money(Number(v)) : String(v));

export const StatusTag = ({ status }: { status: VendorRequestDetail["status"] }) => <Tag color={VR_STATUS[status].color}>{VR_STATUS[status].label}</Tag>;

/** What the seller asked for; for staff, side by side with the current values when there are any. */
export function RequestSummary({ r, documentUrl }: { r: VendorRequestDetail; documentUrl: (docId: string) => string }) {
  const entries = Object.entries(r.payload ?? {}).filter(([k]) => k !== "blockers" && !(r.type === "category_correction" && k === "categoryId"));
  const current = r.current ?? {};
  return <Descriptions size="small" column={1} bordered items={[
    { label: "Type", children: VR_TYPES[r.type].label },
    { label: "Seller", children: <span>{r.storeName}{r.vendorStatus !== "approved" && <Tag color="red" style={{ marginLeft: 6 }}>{r.vendorStatus}</Tag>}</span> },
    ...(r.vendorStatusReason && r.type === "suspension_appeal" ? [{ label: "Suspension reason", children: r.vendorStatusReason }] : []),
    ...(r.productName ? [{ label: "Product", children: <span>{r.productName}{r.productCategory && <small className="modal-copy"> · now in {r.productCategory}</small>}</span> }] : []),
    ...(r.targetCategory ? [{ label: "Move to", children: <strong>{r.targetCategory}</strong> }] : []),
    ...entries.map(([k, v]) => ({
      label: FIELD_LABELS[k] ?? k,
      children: <span><strong>{show(k, v)}</strong>{k in current && <><br /><small className="modal-copy">Now: {show(k, current[k]) || "—"}</small></>}</span>,
    })),
    ...(r.details ? [{ label: "Details", children: <span className="pre-wrap">{r.details}</span> }] : []),
    ...(r.balance ? [{ label: "Balance", children: `${money(r.balance.available)} available · ${money(r.balance.onHold)} on hold` }] : []),
    ...(r.blockers ? [{ label: "Before closing", children: r.blockers.length ? r.blockers.join(" · ") : <Tag color="green">Nothing open</Tag> }] : []),
    ...(r.documents.length ? [{ label: "Documents", children: <Space orientation="vertical">{r.documents.map((d) => <a key={d.id} href={documentUrl(d.id)} target="_blank" rel="noreferrer">{d.fileName}</a>)}</Space> }] : []),
    ...(r.adminNote ? [{ label: "Marketplace note", children: <span className="pre-wrap">{r.adminNote}</span> }] : []),
  ]} />;
}

export function RequestHistory({ r }: { r: VendorRequestDetail }) {
  return <div><h4>History</h4><Timeline items={r.history.map((h) => ({
    color: h.actorRole === "staff" ? "blue" : h.actorRole === "seller" ? "gray" : "green",
    children: <span><strong>{h.action.replace(/_/g, " ")}</strong> · {h.actorEmail || (h.actorRole === "staff" ? "Marketplace" : h.actorRole === "seller" ? "Seller" : "System")} · {dateLabel(h.createdAt, true)}{h.note && <><br /><small className="modal-copy pre-wrap">{h.note}</small></>}</span>,
  }))} /></div>;
}

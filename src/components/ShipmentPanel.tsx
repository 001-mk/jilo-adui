import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Descriptions, InputNumber, Space, Timeline, message } from "../ui";
import { FiExternalLink, FiPrinter, FiTruck } from "react-icons/fi";
import { dateLabel, titleCase, vendorPortalApi, type VendorOrderStatus } from "../api/admin";
import { getAuthError } from "../api/auth";

const BOOKABLE: VendorOrderStatus[] = ["confirmed", "processing"];

/** Courier booking for one of the seller's orders (Shiprocket when enabled on the API). */
export default function ShipmentPanel({ vendorOrderId, status }: { vendorOrderId: string; status: VendorOrderStatus }) {
  const client = useQueryClient(); const [weight, setWeight] = useState<number | null>(null);
  const shipment = useQuery({ queryKey: ["shipment", vendorOrderId], queryFn: () => vendorPortalApi.shipment(vendorOrderId) });
  const book = useMutation({
    mutationFn: () => vendorPortalApi.bookShipment(vendorOrderId, weight ? { weightGrams: weight } : {}),
    onSuccess: () => { message.success("Courier booked. Print the label and pack the parcel."); client.invalidateQueries({ queryKey: ["shipment", vendorOrderId] }); client.invalidateQueries({ queryKey: ["vendor-order", vendorOrderId] }); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const s = shipment.data;
  return (
    <article className="panel">
      <div className="panel-heading"><div><span>Delivery</span><h3><FiTruck /> Shipment</h3></div></div>
      {s ? (
        <Space orientation="vertical" style={{ width: "100%" }}>
          {s.error && <Alert type="error" showIcon message={s.error} />}
          <Descriptions size="small" column={2} items={[
            { label: "Courier", children: s.courierName || "Assigning…" }, { label: "AWB", children: s.awb || "—" },
            { label: "Status", children: titleCase(s.status) }, { label: "Expected", children: s.expectedDeliveryAt ? dateLabel(s.expectedDeliveryAt) : "—" },
          ]} />
          <Space>
            {s.labelUrl && <a href={s.labelUrl} target="_blank" rel="noreferrer"><Button icon={<FiPrinter />}>Print label</Button></a>}
            {s.trackingUrl && <a href={s.trackingUrl} target="_blank" rel="noreferrer"><Button icon={<FiExternalLink />}>Track</Button></a>}
            {!s.awb && <Button loading={book.isPending} onClick={() => book.mutate()}>Retry booking</Button>}
          </Space>
          {!!s.events?.length && <Timeline items={s.events.slice(0, 8).map((e) => ({ children: <span>{e.description || e.rawStatus}<br /><small>{[e.location, dateLabel(e.occurredAt, true)].filter(Boolean).join(" · ")}</small></span> }))} />}
        </Space>
      ) : BOOKABLE.includes(status) ? (
        <Space orientation="vertical">
          <p className="modal-copy">Book a courier pickup and get a shipping label. If automatic booking is off, mark the order shipped and enter the courier and tracking number instead.</p>
          <Space><InputNumber min={1} max={100000} placeholder="Packed weight" addonAfter="g" value={weight} onChange={(v) => setWeight(typeof v === "number" ? v : null)} /><Button type="primary" icon={<FiTruck />} loading={book.isPending} onClick={() => book.mutate()}>Book courier</Button></Space>
          <small className="modal-copy">Leave the weight empty to use the packed weights set on the products.</small>
        </Space>
      ) : <p className="modal-copy">{status === "pending" ? "Confirm the order first, then book a courier." : "No courier booking for this order."}</p>}
    </article>
  );
}

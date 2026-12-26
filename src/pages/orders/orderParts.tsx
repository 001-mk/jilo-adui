import { Avatar, Form, Input, Modal, Select, Steps, Table, Tag, Timeline } from "../../ui";
import { FiEdit3, FiFileText, FiPackage, FiPhone } from "react-icons/fi";
import { dateLabel, money, titleCase, type Address, type Customization, type OrderItem, type StatusEvent, type StatusUpdate, type VendorOrderStatus } from "../../api/admin";
import { FLOW, nextStatuses } from "./orderStatus";

export function AddressBlock({ address }: { address?: Address }) {
  if (!address) return <span>—</span>;
  return (
    <address className="address-block">
      <strong>{address.fullName}</strong>
      <span>{[address.line1, address.line2, address.landmark].filter(Boolean).join(", ")}</span>
      <span>{[address.city, address.state, address.postalCode].filter(Boolean).join(", ")}</span>
      {address.phone && <span className="inline-icon"><FiPhone /> <a href={`tel:${address.phone}`}>{address.phone}</a>{address.alternatePhone ? ` · ${address.alternatePhone}` : ""}</span>}
    </address>
  );
}

/** The buyer's customization request: their details and reference files (photos open, PDFs download). */
export function CustomizationBlock({ value }: { value: Customization }) {
  return (
    <div className="customization-block">
      <Tag color="orange" icon={<FiEdit3 />}>Made to order</Tag>
      {value.details && <p>{value.details}</p>}
      {value.files.length > 0 && (
        <div className="customization-files">
          {value.files.map((f) => f.contentType.startsWith("image/")
            ? <a key={f.url} href={f.url} target="_blank" rel="noreferrer noopener" title={f.name}><img src={f.url} alt={f.name} /></a>
            : <a key={f.url} href={f.url} target="_blank" rel="noreferrer noopener" className="customization-doc"><FiFileText /> {f.name}</a>)}
        </div>
      )}
    </div>
  );
}

export function ItemsTable({ items }: { items?: OrderItem[] }) {
  return (
    <Table size="small" rowKey="id" pagination={false} dataSource={items} scroll={{ x: 520 }} columns={[
      { title: "Item", render: (_: unknown, i: OrderItem) => <div><div className="person-cell"><Avatar shape="square" src={i.imageUrl} icon={<FiPackage />} /><span><strong>{i.productName}</strong><small>{i.variantTitle} · {i.variantSku}</small></span></div>{i.customization && <CustomizationBlock value={i.customization} />}</div> },
      { title: "Qty", dataIndex: "quantity", width: 60 },
      { title: "Price", dataIndex: "unitPrice", render: (v: number) => money(v) },
      { title: "Total", dataIndex: "lineTotal", render: (v: number) => money(v) },
    ]} />
  );
}

/** Progress through the delivery flow; cancelled / returned show where it stopped. */
export function FlowSteps({ status }: { status: VendorOrderStatus }) {
  if (status === "awaiting_payment") return null;
  const stopped = status === "cancelled" || status === "returned";
  const current = stopped ? -1 : FLOW.indexOf(status);
  return (
    <Steps size="small" labelPlacement="vertical" className="order-steps" current={current} status={stopped ? "error" : current === FLOW.length - 1 ? "finish" : "process"}
      items={FLOW.map((s) => ({ title: s === "pending" ? "Received" : titleCase(s) }))} />
  );
}

export function History({ events, storeName }: { events?: StatusEvent[]; storeName?: (vendorOrderId: string) => string | undefined }) {
  if (!events?.length) return null;
  return (
    <Timeline items={events.map((e) => ({
      color: e.toStatus === "cancelled" || e.toStatus === "returned" ? "red" : e.toStatus === "delivered" ? "green" : "blue",
      children: <span><strong>{titleCase(e.toStatus)}</strong>{storeName?.(e.vendorOrderId) ? ` · ${storeName(e.vendorOrderId)}` : ""} · {dateLabel(e.createdAt, true)}<br /><small>by {titleCase(e.changedByRole)}{e.note ? ` — ${e.note}` : ""}</small></span>,
    }))} />
  );
}

/** Status change with the extra fields shipping needs. */
export function StatusModal({ target, vendor, onClose, onSubmit, loading }: { target: { id: string; status: VendorOrderStatus; label: string; deliveryMode?: "courier" | "local" } | null; vendor: boolean; onClose: () => void; onSubmit: (id: string, data: StatusUpdate) => void; loading: boolean }) {
  const [form] = Form.useForm<StatusUpdate>(); const next = Form.useWatch("status", form);
  return (
    <Modal open={Boolean(target)} title={`Update ${target?.label ?? "order"}`} okText="Update status" confirmLoading={loading} onCancel={onClose} onOk={() => form.submit()} forceRender afterOpenChange={(open) => {
      if (!open || !target) return;
      form.resetFields();
      // Preselect the next step on the happy path, so "Confirm order" is one click; cancelling is always a deliberate choice.
      const forward = nextStatuses(target.status, vendor).find((s) => s !== "cancelled" && s !== "returned");
      if (forward) form.setFieldValue("status", forward);
    }}>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => target && onSubmit(target.id, v)}>
        <Form.Item name="status" label="New status" rules={[{ required: true }]}><Select options={(target ? nextStatuses(target.status, vendor) : []).map((s) => ({ value: s, label: titleCase(s) }))} /></Form.Item>
        {next === "delivered" && target?.deliveryMode === "local" && <Form.Item name="deliveryOtp" label="Customer's delivery code" extra={vendor ? "The customer received a 6-digit code when the rider left. Ask for it at the door." : "Or leave empty and write in the note why it was delivered without the code."} rules={[{ required: vendor, pattern: /^\d{6}$/, message: "6 digits" }]}><Input inputMode="numeric" maxLength={6} style={{ maxWidth: 160 }} /></Form.Item>}
        {next === "shipped" && target?.deliveryMode !== "local" && <div className="form-grid"><Form.Item name="carrier" label="Courier"><Input maxLength={80} /></Form.Item><Form.Item name="trackingNumber" label="Tracking number"><Input maxLength={100} /></Form.Item></div>}
        {next === "cancelled" && <p className="modal-copy">If the customer paid online, their money for this part of the order is refunded automatically.</p>}
        <Form.Item name="note" label={next === "cancelled" ? "Reason (shared with the customer)" : "Note"} rules={[{ required: next === "cancelled", message: "Give a reason" }]}><Input.TextArea rows={3} maxLength={500} /></Form.Item>
      </Form>
    </Modal>
  );
}

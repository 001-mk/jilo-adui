import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Empty, Form, Input, Modal, Segmented, Select, Space, Switch, Table, Tag, message } from "../../ui";
import { FiMapPin, FiNavigation, FiPhone, FiPlus, FiTruck, FiUser } from "react-icons/fi";
import { dateLabel, money } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { deliveryApi, type DeliveryPartner, type LocalPackage, type PartnerInput } from "../../api/operations";
import { PageHero, QueryView, StatusTag } from "../../components/ui";
import { useCan, useIsVendor } from "../../components/roles";

type Tab = "packages" | "partners";
const tel = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
const mapsUrl = (a: LocalPackage["address"]) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([a.line1, a.line2, a.city, a.postalCode].filter(Boolean).join(", "))}`;
/** Same rule as the shop: optional +, 7–15 digits; spaces and dashes allowed. */
const PHONE_RULE = { validator: async (_: unknown, v?: string) => { const d = (v ?? "").replace(/[\s-]/g, ""); if (!/^\+?\d{7,15}$/.test(d)) throw new Error("7–15 digits, optionally starting with +"); } };

/** Local delivery (fresh food, ice, same-day): assign riders to packages that don't go by courier. */
export default function LocalDelivery() {
  const vendor = useIsVendor(); const canManage = useCan(vendor ? "store.orders" : "delivery.manage");
  const [tab, setTab] = useState<Tab>("packages");
  const api = deliveryApi(vendor);
  const partners = useQuery({ queryKey: ["delivery-partners", vendor], queryFn: api.partners });
  const active = (partners.data ?? []).filter((p) => p.isActive);
  return <div className="modern-page">
    <PageHero kicker={vendor ? "Seller Hub" : "Orders"} title="Local delivery" description={vendor ? "Packages with local-only products (fresh food, ice) are delivered by you or a marketplace rider within your pincodes. Assign a rider, then move the order to Shipped and Delivered as usual." : "Packages delivered by riders instead of a courier. Assign a marketplace rider or let sellers use their own."}>
      {vendor && <Link to="/store/profile"><Button icon={<FiMapPin />}>My delivery pincodes</Button></Link>}
    </PageHero>
    <div className="table-toolbar wrap"><Segmented value={tab} onChange={(v) => setTab(v as Tab)} options={[{ value: "packages", label: "Packages" }, { value: "partners", label: `Riders (${active.length})` }]} /></div>
    {tab === "packages" ? <Packages vendor={vendor} canManage={canManage} partners={active} /> : <Partners vendor={vendor} canManage={canManage} query={partners} />}
  </div>;
}

function Packages({ vendor, canManage, partners }: { vendor: boolean; canManage: boolean; partners: DeliveryPartner[] }) {
  const client = useQueryClient(); const api = deliveryApi(vendor);
  const [state, setState] = useState("unassigned"); const [page, setPage] = useState(1);
  const params = { page, limit: 20, state };
  const q = useQuery({ queryKey: ["local-packages", vendor, params], queryFn: () => api.packages(params), placeholderData: (o) => o });
  const waiting = useQuery({ queryKey: ["local-packages", vendor, "unassigned-count"], queryFn: () => api.packages({ page: 1, limit: 1, state: "unassigned" }) });
  const assign = useMutation({
    mutationFn: ({ id, partnerId }: { id: string; partnerId: string | null }) => api.assign(id, partnerId),
    onSuccess: (_, v) => { message.success(v.partnerId ? "Rider assigned; the customer was told who is coming" : "Rider removed from the package"); ["local-packages", "delivery-partners"].forEach((k) => client.invalidateQueries({ queryKey: [k] })); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const options = (p: LocalPackage) => partners.filter((d) => !d.vendorId || d.vendorId === p.vendorId).map((d) => ({ value: d.id, label: `${d.name}${d.vendorId ? "" : " (marketplace)"} · ${d.activePackages} active` }));
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap"><Segmented value={state} onChange={(v) => { setState(String(v)); setPage(1); }} options={[{ value: "unassigned", label: waiting.data?.total ? `Needs a rider (${waiting.data.total})` : "Needs a rider" }, { value: "active", label: "In progress" }, { value: "delivered", label: "Delivered" }, { value: "all", label: "All" }]} /></div>
    {!partners.length && <Alert className="catalog-explainer" type="warning" showIcon message="No riders yet" description="Add a rider in the Riders tab before assigning packages." />}
    <QueryView query={q} label="local packages">
      <Table rowKey="id" dataSource={q.data?.items ?? []} loading={q.isFetching} scroll={{ x: 1000 }} locale={{ emptyText: <Empty description="No local packages here" /> }}
        pagination={{ current: page, pageSize: 20, total: q.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
          { title: "Package", render: (_: unknown, p: LocalPackage) => <span><Link to={`/orders?id=${p.id}`}><strong>{p.vendorOrderNumber}</strong></Link><br /><small className="modal-copy">{dateLabel(p.createdAt, true)} · {p.items} items</small></span> },
          ...(!vendor ? [{ title: "Seller", dataIndex: "storeName" }] : []),
          { title: "Deliver to", render: (_: unknown, p: LocalPackage) => <span>{p.address.fullName}{p.address.phone && <> · <a href={tel(p.address.phone)}><FiPhone /> {p.address.phone}</a></>}<br /><small className="modal-copy">{[p.address.line1, p.address.line2, p.address.city, p.address.postalCode].filter(Boolean).join(", ")}</small><br /><a href={mapsUrl(p.address)} target="_blank" rel="noreferrer"><small><FiNavigation /> Directions</small></a></span> },
          { title: "Collect", align: "right" as const, render: (_: unknown, p: LocalPackage) => p.paymentMethod === "cod" ? <strong>{money(p.total)}</strong> : <Tag color="green">Prepaid</Tag> },
          { title: "Status", render: (_: unknown, p: LocalPackage) => <StatusTag value={p.status} /> },
          { title: "Rider", render: (_: unknown, p: LocalPackage) => canManage && !["delivered", "cancelled", "returned"].includes(p.status)
            ? <Select style={{ width: 230 }} placeholder="Assign a rider" value={p.partnerId ?? undefined} allowClear options={options(p)} loading={assign.isPending && assign.variables?.id === p.id} onChange={(partnerId?: string) => assign.mutate({ id: p.id, partnerId: partnerId ?? null })} />
            : p.partnerName ? <span>{p.partnerName}{p.partnerPhone && <><br /><a href={tel(p.partnerPhone)}><small>{p.partnerPhone}</small></a></>}</span> : "—" },
        ]} />
    </QueryView>
  </article>;
}

function Partners({ vendor, canManage, query }: { vendor: boolean; canManage: boolean; query: ReturnType<typeof useQuery<DeliveryPartner[]>> }) {
  const client = useQueryClient(); const api = deliveryApi(vendor); const [form] = Form.useForm<PartnerInput>();
  const [editing, setEditing] = useState<Partial<DeliveryPartner> | null>(null);
  const refresh = () => client.invalidateQueries({ queryKey: ["delivery-partners"] });
  const save = useMutation({
    mutationFn: (d: PartnerInput) => (editing?.id ? api.updatePartner(editing.id, d) : api.createPartner(d)),
    onSuccess: () => { message.success("Rider saved"); setEditing(null); refresh(); }, onError: (e) => message.error(getAuthError(e)),
  });
  const toggle = useMutation({ mutationFn: (p: DeliveryPartner) => api.updatePartner(p.id, { isActive: !p.isActive }), onSuccess: refresh, onError: (e) => message.error(getAuthError(e)) });
  const mine = (p: DeliveryPartner) => (vendor ? Boolean(p.vendorId) : !p.vendorId);
  return <article className="panel directory-panel">
    {canManage && <div className="table-toolbar wrap"><Button type="primary" icon={<FiPlus />} onClick={() => { setEditing({}); form.setFieldsValue({ name: "", phone: "", vehicle: "", area: "" }); }}>Add rider</Button></div>}
    <QueryView query={query} label="riders">
      <Table rowKey="id" dataSource={query.data ?? []} pagination={{ pageSize: 20, hideOnSinglePage: true }} locale={{ emptyText: <Empty description="No riders yet" /> }} columns={[
        { title: "Rider", render: (_: unknown, p: DeliveryPartner) => <div className="person-cell"><FiUser /><span><strong>{p.name}</strong><small><a href={tel(p.phone)}>{p.phone}</a>{p.vehicle ? ` · ${p.vehicle}` : ""}</small></span></div> },
        { title: "Works for", render: (_: unknown, p: DeliveryPartner) => p.vendorId ? <Tag>{vendor ? "Your store" : p.storeName}</Tag> : <Tag color="blue">Marketplace</Tag> },
        { title: "Area", render: (_: unknown, p: DeliveryPartner) => p.area ?? "—" },
        { title: "Active packages", dataIndex: "activePackages" },
        { title: "Delivered", dataIndex: "delivered" },
        { title: "Available", render: (_: unknown, p: DeliveryPartner) => <Switch size="small" checked={p.isActive} disabled={!canManage || (vendor && !mine(p))} onChange={() => toggle.mutate(p)} /> },
        { title: "", render: (_: unknown, p: DeliveryPartner) => canManage && (mine(p) || !vendor) && <Button size="small" onClick={() => { setEditing(p); form.setFieldsValue({ name: p.name, phone: p.phone, vehicle: p.vehicle ?? "", area: p.area ?? "" }); }}>Edit</Button> },
      ]} />
    </QueryView>
    <Modal open={Boolean(editing)} title={editing?.id ? "Edit rider" : "Add rider"} onCancel={() => setEditing(null)} onOk={() => form.submit()} okText="Save" confirmLoading={save.isPending} forceRender>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate({ name: v.name.trim(), phone: v.phone.replace(/[\s-]/g, ""), vehicle: v.vehicle || undefined, area: v.area || undefined })}>
        <Form.Item name="name" label="Name" rules={[{ required: true, min: 2 }]}><Input maxLength={80} prefix={<FiUser />} /></Form.Item>
        <Form.Item name="phone" label="Mobile number" rules={[{ required: true, message: "Enter the rider's mobile number" }, PHONE_RULE]} extra="Shared with the customer when the rider is assigned."><Input maxLength={20} inputMode="tel" placeholder="+91 98765 43210" /></Form.Item>
        <Form.Item name="vehicle" label="Vehicle"><Input maxLength={40} prefix={<FiTruck />} placeholder="Bike KL-07-AB-1234" /></Form.Item>
        <Form.Item name="area" label="Area covered"><Input maxLength={120} placeholder="Kochi city, 682001–682030" /></Form.Item>
      </Form>
    </Modal>
  </article>;
}

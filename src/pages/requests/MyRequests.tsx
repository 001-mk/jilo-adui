import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Drawer, Empty, Form, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Space, Table, Tag, Upload, message } from "../../ui";
import { FiPlus, FiSend, FiUpload } from "react-icons/fi";
import { dateLabel, vendorApi, type Category } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { catalogApi } from "../../api/operations";
import { vendorRequestsApi, VR_GROUP_LABELS, VR_TYPES, type VendorRequestRow, type VendorRequestType } from "../../api/requests";
import { PageHero, QueryView } from "../../components/ui";
import { RequestHistory, RequestSummary, StatusTag } from "./RequestParts";

type Tree = Category & { children?: Tree[] };
const flatten = (nodes: Tree[], path = ""): { value: string; label: string }[] =>
  nodes.flatMap((c) => [{ value: c.id, label: path + c.name }, ...flatten(c.children ?? [], `${path}${c.name} › `)]);

/** Seller Hub: everything the seller needs the marketplace to change or decide. */
export default function MyRequests() {
  const client = useQueryClient(); const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState(params.get("status") || "open"); const [page, setPage] = useState(1); const [search, setSearch] = useState("");
  const [picking, setPicking] = useState(false);
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const [creating, setCreating] = useState<VendorRequestType | null>((params.get("new") as VendorRequestType) || null);
  const store = useQuery({ queryKey: ["store-status"], queryFn: vendorRequestsApi.storeStatus });
  const suspended = store.data && store.data.status !== "approved";
  const query = { page, limit: 20, ...(status !== "all" ? { status } : {}), ...(search ? { search } : {}) };
  const list = useQuery({ queryKey: ["my-requests", query], queryFn: () => vendorRequestsApi.mine(query), placeholderData: (o) => o });
  const refresh = () => ["my-requests", "my-request", "store-status"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const c = list.data?.counts;
  const allowed = (Object.keys(VR_TYPES) as VendorRequestType[]).filter((t) => (suspended ? t === "suspension_appeal" || t === "other" : t !== "suspension_appeal"));
  const clearParam = (k: string) => { if (params.get(k)) { params.delete(k); setParams(params, { replace: true }); } };
  return <div className="modern-page">
    <PageHero kicker="Seller Hub" title="Requests" description="Ask the marketplace for anything you can't change yourself: business name or pickup address, a GST rate or dropdown value that's missing, moving a product to the right category, commission, early payouts, settlement disputes, or closing your store. You'll get an email when it's decided.">
      <Button type="primary" icon={<FiPlus />} onClick={() => setPicking(true)}>New request</Button>
    </PageHero>
    {suspended && <Alert className="page-alert" type="error" showIcon message={`Your store is ${store.data!.status}`}
      description={<span>{store.data!.statusReason || "Contact the marketplace for details."} {store.data!.openAppeal ? `Your appeal ${store.data!.openAppeal} is being reviewed.` : <Button size="small" type="link" onClick={() => setCreating("suspension_appeal")}>Appeal this decision</Button>}</span>} />}
    <article className="panel directory-panel">
      {(c?.needsInfo ?? 0) > 0 && status !== "needs_info" && <Alert className="catalog-explainer" type="warning" showIcon message={`${c!.needsInfo} request${c!.needsInfo === 1 ? " needs" : "s need"} your reply`} description="The marketplace asked for more information. Reply or add a document so they can decide." action={<Button size="small" onClick={() => { setStatus("needs_info"); setPage(1); }}>Show</Button>} />}
      <div className="table-toolbar wrap">
        <Segmented value={status} onChange={(v) => { setStatus(String(v)); setPage(1); }} options={[{ value: "open", label: `Open${c ? ` (${c.open})` : ""}` }, { value: "needs_info", label: `Needs your reply${c?.needsInfo ? ` (${c.needsInfo})` : ""}` }, { value: "approved", label: "Approved" }, { value: "rejected", label: "Rejected" }, { value: "all", label: `All${c ? ` (${c.all})` : ""}` }]} />
        <Input.Search allowClear placeholder="Subject or request number" style={{ maxWidth: 260 }} onSearch={(v) => { setSearch(v.trim()); setPage(1); }} />
      </div>
      <QueryView query={list} label="requests">
        <Table rowKey="id" rowClassName="clickable-row" onRow={(r) => ({ onClick: () => setOpenId(r.id) })} dataSource={list.data?.items ?? []} loading={list.isFetching} locale={{ emptyText: <Empty description={search ? "No request matches" : status === "open" ? <span>Nothing open. Need something changed? <Button size="small" type="link" onClick={() => setPicking(true)}>Start a request</Button></span> : "No requests"} /> }}
          pagination={{ current: page, pageSize: 20, total: list.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
            { title: "Request", render: (_: unknown, r: VendorRequestRow) => <span><strong>{r.subject}</strong><br /><small className="modal-copy">{VR_TYPES[r.type].label} · {r.number}</small></span> },
            { title: "Sent", render: (_: unknown, r: VendorRequestRow) => <span>{dateLabel(r.createdAt)}{r.updatedAt && r.updatedAt !== r.createdAt && <><br /><small className="modal-copy">Updated {dateLabel(r.updatedAt)}</small></>}</span> },
            { title: "Status", render: (_: unknown, r: VendorRequestRow) => <span><StatusTag status={r.status} />{r.adminNote && ["needs_info", "rejected"].includes(r.status) && <><br /><small className="modal-copy">{r.adminNote}</small></>}</span> },
          ]} />
      </QueryView>
    </article>
    <TypePicker open={picking} allowed={allowed} onClose={() => setPicking(false)} onPick={(t) => { setPicking(false); setCreating(t); }} />
    <NewRequest type={creating} onClose={() => { setCreating(null); clearParam("new"); }} onCreated={(id) => { refresh(); setOpenId(id); }} />
    <Detail id={openId} onClose={() => { setOpenId(null); clearParam("id"); }} onChanged={refresh} />
  </div>;
}

/** Every request type with a line about when to use it, grouped like the hub's menu. */
function TypePicker({ open, allowed, onClose, onPick }: { open: boolean; allowed: VendorRequestType[]; onClose: () => void; onPick: (t: VendorRequestType) => void }) {
  return <Modal open={open} title="What do you need?" footer={null} onCancel={onClose} width={720}>
    <p className="modal-copy">Pick the closest match: the form asks for exactly what the marketplace needs to decide. For a question or a problem, use <b>Support</b> instead.</p>
    {(Object.keys(VR_GROUP_LABELS) as (keyof typeof VR_GROUP_LABELS)[]).map((g) => {
      const types = allowed.filter((t) => VR_TYPES[t].group === g);
      return types.length > 0 && <div key={g} style={{ marginBottom: 14 }}>
        <h4 style={{ margin: "0 0 8px" }}>{VR_GROUP_LABELS[g]}</h4>
        <div className="request-types">{types.map((t) => <button key={t} type="button" className="request-type" onClick={() => onPick(t)}><strong>{VR_TYPES[t].label}</strong><span>{VR_TYPES[t].hint}</span></button>)}</div>
      </div>;
    })}
  </Modal>;
}

const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
/** Same limits as the API: PDF or image, 8 MB, 5 files per request. */
const checkDoc = (f: File, count: number) => (count >= 5 ? "A request can have at most 5 documents" : !DOC_TYPES.includes(f.type) ? "Use a PDF, JPEG, PNG or WebP file" : f.size > 8 * 1024 * 1024 ? "Files must be 8 MB or smaller" : null);

interface FormShape { subject: string; details?: string; productId?: string; storeName?: string; line1?: string; line2?: string; city?: string; state?: string; postalCode?: string; gstin?: string; courierPickupLocation?: string; rate?: number; hsn?: string; categoryId?: string; attributeKey?: string; value?: string; unit?: string; requestedRate?: number; amountRupees?: number }

function NewRequest({ type, onClose, onCreated }: { type: VendorRequestType | null; onClose: () => void; onCreated: (id: string) => void }) {
  const [form] = Form.useForm<FormShape>();
  useEffect(() => { if (type) form.resetFields(); }, [type, form]);
  const needsCategories = type === "attribute_value" || type === "category_correction";
  const categories = useQuery({ queryKey: ["category-tree"], queryFn: vendorApi.categories, enabled: needsCategories, staleTime: 5 * 60_000 });
  const products = useQuery({ queryKey: ["my-products-picker"], queryFn: () => vendorApi.products.list({ page: 1, limit: 100, sort: "updated" }), enabled: type === "category_correction" });
  const categoryId = Form.useWatch("categoryId", form);
  const attributes = useQuery({ queryKey: ["vendor-attributes", categoryId], queryFn: () => catalogApi.vendor.attributes(categoryId!), enabled: type === "attribute_value" && Boolean(categoryId) });
  const closure = useQuery({ queryKey: ["closure-check"], queryFn: vendorRequestsApi.closureCheck, enabled: type === "account_closure" });
  const categoryOptions = useMemo(() => flatten((categories.data ?? []) as Tree[]), [categories.data]);
  const create = useMutation({
    mutationFn: async (v: FormShape) => {
      const payload: Record<string, unknown> = {};
      if (type === "profile_change") {
        if (!v.storeName?.trim() && !v.line1?.trim() && !v.gstin?.trim() && !v.courierPickupLocation?.trim()) throw new Error("Fill in at least one thing to change: name, pickup address, GSTIN or courier pickup location.");
        if (v.storeName) payload.storeName = v.storeName.trim();
        if (v.line1) payload.address = { line1: v.line1, line2: v.line2 || undefined, city: v.city, state: v.state, postalCode: v.postalCode, country: "IN" };
        if (v.gstin) payload.gstin = v.gstin.toUpperCase();
        if (v.courierPickupLocation) payload.courierPickupLocation = v.courierPickupLocation;
      }
      if (type === "tax_rate") Object.assign(payload, { rate: v.rate, ...(v.hsn ? { hsn: v.hsn } : {}) });
      if (type === "attribute_value") Object.assign(payload, { categoryId: v.categoryId, attributeKey: v.attributeKey, value: v.value });
      if (type === "unit") payload.unit = v.unit;
      if (type === "category_correction") payload.categoryId = v.categoryId;
      if (type === "commission_revision" && v.requestedRate !== undefined) payload.requestedRate = v.requestedRate;
      if ((type === "early_payout" || type === "settlement_dispute") && v.amountRupees) payload.amount = Math.round(v.amountRupees * 100);
      return vendorRequestsApi.create({ type: type!, subject: v.subject.trim(), details: v.details?.trim() || undefined, productId: v.productId, payload });
    },
    onSuccess: (r) => { message.success(`Request ${r.number} sent`); onClose(); onCreated(r.id); },
    onError: (e) => message.error(e instanceof Error && !("response" in e) ? e.message : getAuthError(e)),
  });
  if (!type) return null;
  const meta = VR_TYPES[type];
  const blockers = closure.data?.blockers ?? [];
  return <Modal open title={meta.label} onCancel={onClose} okText="Send request" confirmLoading={create.isPending} onOk={() => form.submit()} okButtonProps={{ disabled: type === "account_closure" && blockers.length > 0 }} width={620} destroyOnHidden>
    <p className="modal-copy">{meta.hint}</p>
    {type === "account_closure" && closure.data && (blockers.length
      ? <Alert type="warning" showIcon message="Finish these first" description={blockers.join(" · ")} style={{ marginBottom: 12 }} />
      : <Alert type="info" showIcon message="Your listings will be archived and the store closed when approved." style={{ marginBottom: 12 }} />)}
    <Form form={form} layout="vertical" onFinish={(v) => create.mutate(v)} requiredMark="optional">
      <Form.Item name="subject" label="Subject" rules={[{ required: true, min: 3, max: 160 }]}><Input maxLength={160} placeholder="One line about what you need" /></Form.Item>
      {type === "profile_change" && <>
        <Alert type="info" showIcon message="Fill in only what changes. Upload proof (GST certificate, rent agreement…) after sending." style={{ marginBottom: 12 }} />
        <Form.Item name="storeName" label="New business / store name" rules={[{ min: 3, max: 120 }]}><Input maxLength={120} /></Form.Item>
        <div className="form-grid">
          <Form.Item name="line1" label="New pickup address"><Input maxLength={200} placeholder="Building, street" /></Form.Item>
          <Form.Item name="line2" label="Area / landmark"><Input maxLength={200} /></Form.Item>
          <Form.Item name="city" label="City" dependencies={["line1"]} rules={[({ getFieldValue }) => ({ required: Boolean(getFieldValue("line1")) })]}><Input maxLength={100} /></Form.Item>
          <Form.Item name="state" label="State" dependencies={["line1"]} rules={[({ getFieldValue }) => ({ required: Boolean(getFieldValue("line1")) })]}><Input maxLength={100} /></Form.Item>
          <Form.Item name="postalCode" label="Pincode" dependencies={["line1"]} rules={[({ getFieldValue }) => ({ required: Boolean(getFieldValue("line1")), pattern: /^[1-9]\d{5}$/, message: "6-digit pincode" })]}><Input inputMode="numeric" maxLength={6} /></Form.Item>
          <Form.Item name="gstin" label="New GSTIN" rules={[{ pattern: /^[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z][Zz][0-9A-Za-z]$/, message: "Not a valid GSTIN" }]}><Input maxLength={15} /></Form.Item>
        </div>
        <Form.Item name="courierPickupLocation" label="Courier pickup location name"><Input maxLength={60} /></Form.Item>
      </>}
      {type === "tax_rate" && <div className="form-grid">
        <Form.Item name="rate" label="GST rate (%)" rules={[{ required: true }]}><InputNumber min={0} max={100} precision={2} style={{ width: "100%" }} /></Form.Item>
        <Form.Item name="hsn" label="HSN code" rules={[{ pattern: /^\d{4,8}$/, message: "4-8 digits" }]}><Input inputMode="numeric" maxLength={8} /></Form.Item>
      </div>}
      {type === "attribute_value" && <>
        <Form.Item name="categoryId" label="Category" rules={[{ required: true }]}><Select showSearch optionFilterProp="label" options={categoryOptions} loading={categories.isLoading} onChange={() => form.setFieldValue("attributeKey", undefined)} /></Form.Item>
        <Form.Item name="attributeKey" label="Attribute" rules={[{ required: true }]} extra={categoryId && attributes.data && !attributes.data.some((a) => a.type === "select") ? "This category has no dropdown attributes: type any value on the product." : undefined}>
          <Select options={(attributes.data ?? []).filter((a) => a.type === "select").map((a) => ({ value: a.key, label: `${a.label} (now: ${a.options.join(", ")})` }))} loading={attributes.isLoading} disabled={!categoryId} />
        </Form.Item>
        <Form.Item name="value" label="Value to add" rules={[{ required: true, max: 60 }]}><Input maxLength={60} /></Form.Item>
      </>}
      {type === "unit" && <Form.Item name="unit" label="Unit" rules={[{ required: true, max: 20 }]}><Input maxLength={20} placeholder="e.g. dozen" /></Form.Item>}
      {type === "category_correction" && <>
        <Form.Item name="productId" label="Product" rules={[{ required: true }]}><Select showSearch optionFilterProp="label" loading={products.isLoading} options={(products.data?.items ?? []).filter((p) => p.status !== "archived").map((p) => ({ value: p.id, label: p.name }))} /></Form.Item>
        <Form.Item name="categoryId" label="Correct category" rules={[{ required: true }]}><Select showSearch optionFilterProp="label" options={categoryOptions} loading={categories.isLoading} /></Form.Item>
      </>}
      {type === "commission_revision" && <Form.Item name="requestedRate" label="Commission you are asking for (%)"><InputNumber min={0} max={100} precision={2} style={{ width: "100%" }} /></Form.Item>}
      {(type === "early_payout" || type === "settlement_dispute") && <Form.Item name="amountRupees" label={type === "early_payout" ? "Amount you need (₹)" : "Amount in dispute (₹)"}><InputNumber min={1} precision={2} style={{ width: "100%" }} /></Form.Item>}
      <Form.Item name="details" label={type === "suspension_appeal" ? "Why should the store be reinstated? What did you fix?" : type === "settlement_dispute" ? "Which payout or order, and what looks wrong?" : "Details"} rules={type === "suspension_appeal" || type === "settlement_dispute" || type === "other" ? [{ required: true, min: 10 }] : []}>
        <Input.TextArea rows={4} maxLength={4000} showCount />
      </Form.Item>
    </Form>
  </Modal>;
}

function Detail({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const q = useQuery({ queryKey: ["my-request", id], queryFn: () => vendorRequestsApi.get(id!), enabled: Boolean(id) });
  const r = q.data; const [note, setNote] = useState("");
  useEffect(() => setNote(""), [id]);
  const onError = (e: unknown) => message.error(getAuthError(e));
  const done = (msg: string) => () => { message.success(msg); q.refetch(); onChanged(); };
  const reply = useMutation({ mutationFn: () => vendorRequestsApi.reply(id!, note.trim()), onSuccess: () => { setNote(""); done("Reply sent")(); }, onError });
  const cancel = useMutation({ mutationFn: () => vendorRequestsApi.cancel(id!), onSuccess: done("Request cancelled"), onError });
  const upload = useMutation({ mutationFn: (f: File) => vendorRequestsApi.upload(id!, f), onSuccess: done("Document added"), onError });
  const open = r && ["pending", "under_review", "needs_info"].includes(r.status);
  return <Drawer size={640} open={Boolean(id)} onClose={onClose} title={r ? `${VR_TYPES[r.type].label} · ${r.number}` : "Request"} extra={r && <StatusTag status={r.status} />}>
    {r && <Space orientation="vertical" size="large" style={{ width: "100%" }}>
      <h3 style={{ margin: 0 }}>{r.subject}</h3>
      {r.status === "needs_info" && <Alert type="warning" showIcon message="The marketplace needs more from you" description={r.adminNote} />}
      {r.status === "rejected" && <Alert type="error" showIcon message="Not approved" description={r.adminNote} />}
      {r.status === "approved" && <Alert type="success" showIcon message="Approved" description={r.adminNote || "The change has been made."} />}
      <RequestSummary r={r} documentUrl={(doc) => vendorRequestsApi.documentUrl(r.id, doc)} />
      {open && <Space orientation="vertical" style={{ width: "100%" }}>
        <Input.TextArea rows={3} maxLength={1000} showCount value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && note.trim()) reply.mutate(); }} placeholder={r.status === "needs_info" ? "Your answer (Ctrl+Enter to send)" : "Add a message for the marketplace team (Ctrl+Enter to send)"} autoFocus={r.status === "needs_info"} />
        <Space wrap>
          <Button type="primary" icon={<FiSend />} disabled={!note.trim()} loading={reply.isPending} onClick={() => reply.mutate()}>{r.status === "needs_info" ? "Send answer" : "Send"}</Button>
          <Upload accept="application/pdf,image/jpeg,image/png,image/webp" showUploadList={false} beforeUpload={(f) => { const err = checkDoc(f, r.documents.length); if (err) message.warning(err); else upload.mutate(f); return false; }}><Button icon={<FiUpload />} loading={upload.isPending} disabled={r.documents.length >= 5}>Add document</Button></Upload>
          <Popconfirm title="Cancel this request?" description="The marketplace stops working on it. You can send a new one later." okText="Cancel request" okButtonProps={{ danger: true }} cancelText="Keep it" onConfirm={() => cancel.mutate()}><Button danger>Cancel request</Button></Popconfirm>
        </Space>
        <small className="modal-copy">PDF, JPEG, PNG or WebP, up to 8 MB, at most 5 files ({r.documents.length} added).</small>
      </Space>}
      {r.documents.length === 0 && !open && <Tag>No documents</Tag>}
      <RequestHistory r={r} />
    </Space>}
  </Drawer>;
}

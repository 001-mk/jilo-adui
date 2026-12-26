import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Alert, Button, Form, Input, Modal, Select, Space, Tag, Upload, message } from "../ui";
import { FiCheck, FiUpload } from "react-icons/fi";
import { getAuthError } from "../api/auth";
import { catalogApi, REQUEST_TYPE_LABELS, type CatalogRequestInput, type CatalogRequestType, type Similar } from "../api/operations";
import { ImageInput } from "./ui";

export interface RequestTarget { type: CatalogRequestType; parentId?: string; parentName?: string; brandId?: string; brandName?: string; productId?: string; productName?: string }

const COPY: Record<CatalogRequestType, { title: string; intro: string; name: string; image: string }> = {
  category: { title: "Request a new category", intro: "Ask the marketplace to add a top-level category. Your product can be saved as a draft meanwhile; it is updated automatically when approved.", name: "Category name", image: "Category image (optional)" },
  subcategory: { title: "Request a new subcategory", intro: "Ask for a subcategory under an existing category.", name: "Subcategory name", image: "Image (optional)" },
  brand: { title: "Request a new brand", intro: "Brands are checked before they are added, so customers can trust them. For homemade or local products you can also choose “Own brand” or “Unbranded / Generic” instead.", name: "Brand name", image: "Brand logo" },
  brand_authorization: { title: "Request brand authorization", intro: "This brand can only be sold by authorised sellers. Upload your dealership, distributor or brand-owner letter after sending the request.", name: "", image: "" },
};

/**
 * Sellers ask for a missing category, subcategory or brand (or permission to sell a restricted brand).
 * Similar existing entries are shown while typing so duplicates are caught before they reach staff.
 */
export default function CatalogRequestModal({ target, categories, onClose, onCreated, onUseExisting }: {
  target: RequestTarget | null;
  categories: { id: string; name: string }[];
  onClose: () => void;
  onCreated: (request: { id: string; number: string; type: CatalogRequestType; name: string; joined: boolean }) => void;
  onUseExisting?: (type: CatalogRequestType, id: string) => void;
}) {
  const [form] = Form.useForm<CatalogRequestInput>();
  const [similar, setSimilar] = useState<Similar | null>(null);
  const [created, setCreated] = useState<{ id: string; number: string; joined: boolean } | null>(null);
  const name = Form.useWatch("name", form); const parentId = Form.useWatch("parentId", form);
  const type = target?.type;
  useEffect(() => { if (target) { form.resetFields(); form.setFieldsValue({ parentId: target.parentId, sampleProduct: target.productName }); setSimilar(null); setCreated(null); } }, [target, form]);
  useEffect(() => {
    if (!type || type === "brand_authorization" || !name || name.trim().length < 2) { setSimilar(null); return; }
    const t = setTimeout(() => { catalogApi.vendor.similar(type, name.trim(), parentId).then(setSimilar).catch(() => setSimilar(null)); }, 350);
    return () => clearTimeout(t);
  }, [type, name, parentId]);
  const send = useMutation({
    mutationFn: (v: CatalogRequestInput) => catalogApi.vendor.create({ ...v, type: target!.type, brandId: target!.brandId, productId: target!.productId, imageUrl: v.imageUrl || undefined, website: v.website || undefined }),
    onSuccess: (r) => {
      message.success(r.joined ? `Someone already asked for this: you were added to request ${r.number}` : `Request ${r.number} sent for approval`);
      onCreated({ id: r.id, number: r.number, type: r.type, name: r.name, joined: r.joined });
      if (target!.type === "brand" || target!.type === "brand_authorization") setCreated({ id: r.id, number: r.number, joined: r.joined }); else onClose();
    },
    onError: (e) => message.error(getAuthError(e)),
  });
  const upload = useMutation({ mutationFn: (file: File) => catalogApi.vendor.upload(created!.id, file), onSuccess: () => message.success("Document added"), onError: (e) => message.error(getAuthError(e)) });
  if (!target || !type) return null;
  const c = COPY[type];
  const exact = similar?.existing.find((e) => e.exact && e.isActive);
  return <Modal open title={c.title} width={620} onCancel={onClose}
    footer={created ? <Button type="primary" onClick={onClose}>Done</Button> : <Space><Button onClick={onClose}>Cancel</Button><Button type="primary" loading={send.isPending} disabled={Boolean(exact)} onClick={() => form.submit()}>Send request</Button></Space>}>
    {created ? <Space orientation="vertical" style={{ width: "100%" }}>
      <Alert type="success" showIcon message={`Request ${created.number} sent`} description="We will notify you when it is reviewed. Supporting documents (trademark certificate, brand-owner or distributor letter) speed up approval." />
      <Upload accept="application/pdf,image/jpeg,image/png,image/webp" showUploadList={false} beforeUpload={(f) => { if (f.size > 8 * 1024 * 1024) { message.error("Max 8 MB"); return Upload.LIST_IGNORE; } upload.mutate(f); return false; }}>
        <Button icon={<FiUpload />} loading={upload.isPending}>Upload a document (PDF or image)</Button>
      </Upload>
    </Space> : <>
      <p className="modal-copy">{c.intro}</p>
      {target.productName && <Alert style={{ marginBottom: 12 }} type="info" showIcon message={`“${target.productName}” will be saved as a draft and updated automatically when this is approved.`} />}
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => send.mutate(v)}>
        {type === "brand_authorization" ? <Alert style={{ marginBottom: 12 }} type="warning" showIcon message={`Brand: ${target.brandName}`} /> : <>
          {type === "subcategory" && <Form.Item name="parentId" label="Parent category" rules={[{ required: true, message: "Choose the parent category" }]}><Select showSearch optionFilterProp="label" options={categories.map((x) => ({ value: x.id, label: x.name }))} /></Form.Item>}
          <Form.Item name="name" label={c.name} rules={[{ required: true, min: 2, max: 80 }]}><Input maxLength={80} autoFocus /></Form.Item>
          {similar && (similar.existing.length > 0 || similar.requests.length > 0) && <Alert style={{ marginBottom: 12 }} type={exact ? "error" : "warning"} showIcon
            message={exact ? `“${exact.name}” already exists: choose it instead` : "Is it one of these?"}
            description={<Space orientation="vertical" size={4}>
              {similar.existing.map((e) => <Space key={e.id} wrap><Tag color={e.isActive ? "green" : "default"}>{e.isActive ? "Exists" : "Inactive"}</Tag><span>{e.name}{e.parentName ? ` (in ${e.parentName})` : ""}</span>{e.isActive && onUseExisting && <Button size="small" icon={<FiCheck />} onClick={() => { onUseExisting(type, e.id); onClose(); }}>Use this</Button>}</Space>)}
              {similar.requests.map((r) => <Space key={r.id}><Tag color="orange">Requested</Tag><span>{r.name} ({r.number}): sending yours adds you to that request</span></Space>)}
            </Space>} />}
        </>}
        <Form.Item name="description" label="Description" rules={[{ required: true, min: 10, max: 1000 }]} extra={type === "brand" ? "Who makes it, where, and what they sell." : "What kind of products belong here?"}><Input.TextArea rows={3} maxLength={1000} /></Form.Item>
        {type !== "brand_authorization" && <Form.Item name="imageUrl" label={c.image} rules={type === "brand" ? [{ required: true, message: "Upload the brand logo" }] : []}><ImageInput folder="products" /></Form.Item>}
        {(type === "brand" || type === "brand_authorization") && <Form.Item name="website" label="Official website (optional)" rules={[{ type: "url", message: "Full link, e.g. https://brand.example" }]}><Input maxLength={300} placeholder="https://" /></Form.Item>}
        <Form.Item name="sampleProduct" label="A product you will list under it" rules={[{ required: true, min: 2, max: 200 }]}><Input maxLength={200} placeholder="e.g. Cold pressed groundnut oil, 1 L" /></Form.Item>
        <Form.Item name="reason" label="Why is it needed?" rules={[{ required: true, min: 10, max: 1000 }]}><Input.TextArea rows={2} maxLength={1000} placeholder={type === "brand_authorization" ? "e.g. We are the authorised distributor for Kerala since 2021." : "e.g. None of the current categories fit our cold pressed oils."} /></Form.Item>
      </Form>
      <small className="modal-copy">{REQUEST_TYPE_LABELS[type]} requests are reviewed by the marketplace team, usually within 2 working days.</small>
    </>}
  </Modal>;
}

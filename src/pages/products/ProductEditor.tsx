import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Drawer, Form, Input, Modal, Radio, Select, Skeleton, Space, Switch, Tag, Tooltip, message } from "../../ui";
import { FiPlus, FiZap } from "react-icons/fi";


import { commissionMath, sellerToolsApi, type ListingDraft } from "../../api/commerce";
import { vendorApi, type Category, type ProductInput } from "../../api/admin";
import { apiGet, getAuthError } from "../../api/auth";
import { Link } from "react-router-dom";
import { ImageInput } from "../../components/ui";
import CatalogRequestModal, { type RequestTarget } from "../../components/CatalogRequestModal";
import { catalogApi, REQUEST_STATUS_COLORS, REQUEST_TYPE_LABELS, type CatalogRequestStatus, type CatalogRequestType, type CategoryAttribute } from "../../api/operations";
import { toPaise, toRupees } from "../../components/roles";
import { AttributeField, VariantSection } from "./VariantDesigner";
import { emptyVariant, type FormVariant } from "./variants";

type Node = Pick<Category, "id" | "name"> & { children?: Node[] };
type FormValues = Omit<ProductInput, "images" | "variants"> & { images: string[]; variants: FormVariant[]; topCategoryId?: string; brandSel?: string };
type Pending = { id: string; number: string; type: CatalogRequestType; name: string; status?: string; adminNote?: string | null };
/** Every descendant of a category, labelled with its path ("Oils › Cold pressed"). */
const descendants = (node: Node | undefined, path = ""): { value: string; label: string }[] =>
  (node?.children ?? []).flatMap((c) => [{ value: c.id, label: path + c.name }, ...descendants(c, `${path}${c.name} › `)]);
const rootOf = (nodes: Node[], id?: string | null): string | undefined => {
  if (!id) return undefined;
  const has = (n: Node): boolean => n.id === id || (n.children ?? []).some(has);
  return nodes.find(has)?.id;
};
/** Create / edit a listing. Vendors only: admins review products, they don't author them. */
export default function ProductEditor({ productId, onClose, onSaved }: { productId: string | null; onClose: () => void; onSaved: () => void }) {
  const [form] = Form.useForm<FormValues>(); const isNew = productId === "new";
  const categories = useQuery({ queryKey: ["category-tree"], queryFn: vendorApi.categories, enabled: Boolean(productId), staleTime: 5 * 60_000 });
  const catalog = useQuery({ queryKey: ["vendor-catalog-values"], queryFn: () => vendorApi.products.list({ page: 1, limit: 100, sort: "updated" }), enabled: Boolean(productId), staleTime: 60_000 });
  const product = useQuery({ queryKey: ["vendor-product", productId], queryFn: () => vendorApi.products.get(productId!), enabled: Boolean(productId) && !isNew });
  // Master brand list: built-in choices first, then marketplace brands (restricted ones need authorization).
  const taxRates = useQuery({ queryKey: ["vendor-tax-rates"], queryFn: () => apiGet<{ rates: number[] }>("/vendor/tax-rates"), enabled: Boolean(productId), staleTime: 10 * 60_000 });
  const brands = useQuery({ queryKey: ["vendor-master-brands"], queryFn: catalogApi.vendor.brands, enabled: Boolean(productId), staleTime: 60_000 });
  const brandOptions = [
    { label: "No brand / your own", options: [{ value: "mode:generic", label: "Unbranded / Generic" }, { value: "mode:own", label: "Own brand (your store name)" }] },
    { label: "Brands", options: (brands.data?.items ?? []).filter((b) => b.kind === "brand").map((b) => ({ value: b.id, label: b.requiresAuthorization && !b.authorized ? `${b.name} (authorised sellers only)` : b.name, disabled: b.requiresAuthorization && !b.authorized })) },
  ];
  const restricted = (brands.data?.items ?? []).filter((b) => b.kind === "brand" && b.requiresAuthorization && !b.authorized);
  const [pending, setPending] = useState<Pending[]>([]);
  const [requesting, setRequesting] = useState<RequestTarget | null>(null);
  const linkOptions = (catalog.data?.items ?? []).filter((item) => item.id !== productId && item.status !== "archived").map((item) => ({ value: item.id, label: item.name + (item.status === "active" ? "" : ` (${item.status.replace("_", " ")})`) }));
  const tagOptions = [...new Set((catalog.data?.items ?? []).flatMap((item) => item.tags))].sort().map((value) => ({ value }));
  useEffect(() => {
    if (!productId) return;
    if (isNew) { setPending([]); form.resetFields(); form.setFieldsValue({ taxRate: 0, images: [], tags: [], linkedProductIds: [], brandSel: "mode:generic", variants: [{ ...emptyVariant } as FormVariant] }); return; }
    const p = product.data; if (!p) return;
    setPending((p.catalogRequests ?? []).map((r) => ({ ...r, type: r.type as CatalogRequestType })));
    form.setFieldsValue({ name: p.name, description: p.description, shortDescription: p.shortDescription, categoryId: p.categoryId ?? undefined, topCategoryId: rootOf(categories.data ?? [], p.categoryId), brandSel: p.brandId ?? undefined, specs: p.specs ?? {}, hsnCode: p.hsnCode ?? undefined, deliveryType: p.deliveryType ?? "standard", isCustomizable: Boolean(p.isCustomizable), customizationRequired: Boolean(p.customizationRequired), customizationHint: p.customizationHint ?? undefined, linkedProductIds: p.linkedProductIds ?? [], tags: p.tags, taxRate: Number(p.taxRate), images: p.images.map((i) => i.url), variants: p.variants.map((v) => ({ ...v, price: toRupees(v.vendorPrice ?? v.price)!, compareAtPrice: toRupees(v.compareAtPrice) })) });
  }, [productId, product.data, categories.data]);

  const save = useMutation({
    mutationFn: ({ values: all, submit }: { values: FormValues; submit: boolean }) => {
      const { topCategoryId: _top, brandSel, ...values } = all;
      const data: ProductInput = {
        ...values, hsnCode: values.hsnCode || undefined, shortDescription: values.shortDescription || undefined, submit,
        isCustomizable: Boolean(values.isCustomizable), customizationRequired: Boolean(values.isCustomizable && values.customizationRequired), customizationHint: values.isCustomizable ? (values.customizationHint ?? "").trim() : "",
        brand: undefined,
        ...(brandSel === "mode:own" ? { brandMode: "own" as const } : brandSel === "mode:generic" ? { brandMode: "generic" as const } : brandSel ? { brandId: brandSel } : {}),
        ...(pending.some((r) => r.type === "category" || r.type === "subcategory") && !values.categoryId ? { categoryId: undefined } : {}),
        catalogRequestIds: isNew ? pending.filter((r) => !r.status || ["pending", "under_review", "revision_required"].includes(r.status)).map((r) => r.id) : pending.filter((r) => !r.status).map((r) => r.id),
        specs: Object.fromEntries(Object.entries(values.specs ?? {}).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "").map(([k, v]) => [k, String(v)])),
        images: (values.images ?? []).map((url) => ({ url, alt: values.name })),
        variants: values.variants.map(({ sku, title, attributes, stock, isActive, imageUrl, weightGrams, batchNumber, expiresOn, barcode, price, compareAtPrice }) => ({ sku, title, ...(attributes && Object.keys(attributes).length ? { attributes: Object.fromEntries(Object.entries(attributes).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "").map(([k, v]) => [k, String(v)])) } : {}), stock, isActive, imageUrl: imageUrl && (values.images ?? []).includes(imageUrl) ? imageUrl : undefined, weightGrams: weightGrams || undefined, batchNumber: batchNumber || undefined, expiresOn: expiresOn || undefined, barcode: barcode?.trim() || undefined, price: toPaise(price)!, compareAtPrice: toPaise(compareAtPrice) || undefined })),
      };
      return isNew ? vendorApi.products.create(data) : vendorApi.products.update(productId!, data);
    },
    onSuccess: (_, { submit }) => { message.success(submit ? "Submitted for review" : "Draft saved"); onSaved(); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const ai = useQuery({ queryKey: ["ai-status"], queryFn: sellerToolsApi.aiStatus, enabled: Boolean(productId), staleTime: 10 * 60_000 });
  const [aiOpen, setAiOpen] = useState(false); const [notes, setNotes] = useState(""); const [missing, setMissing] = useState<string[]>([]);
  const categoryName = (id?: string) => { const walk = (nodes: Node[]): string | undefined => { for (const n of nodes) { if (n.id === id) return n.name; const hit = walk(n.children ?? []); if (hit) return hit; } return undefined; }; return id ? walk(categories.data ?? []) : undefined; };
  const writer = useMutation({
    mutationFn: () => sellerToolsApi.draftListing({ notes: notes.trim(), category: categoryName(form.getFieldValue("categoryId")), brand: (brands.data?.items ?? []).find((b) => b.id === form.getFieldValue("brandSel"))?.name, currentName: form.getFieldValue("name") || undefined }),
    onSuccess: (d: ListingDraft) => {
      form.setFieldsValue({ name: d.name, shortDescription: d.shortDescription, description: d.description, tags: d.tags, ...(d.suggestedHsnCode && !form.getFieldValue("hsnCode") ? { hsnCode: d.suggestedHsnCode } : {}) });
      setMissing(d.missingInfo); setAiOpen(false);
      message.success("Draft written. Check every detail before submitting.");
    },
    onError: (e) => message.error(getAuthError(e)),
  });
  const categoryId = Form.useWatch("categoryId", form);
  const customizable = Form.useWatch("isCustomizable", form);
  const topCategoryId = Form.useWatch("topCategoryId", form);
  const roots = (categories.data ?? []) as Node[];
  const top = roots.find((c) => c.id === topCategoryId);
  // A category without subcategories is its own leaf: list it so the (disabled) box shows its name, not its id.
  const subOptions = top && !top.children?.length ? [{ value: top.id, label: top.name }] : descendants(top);
  const attributes = useQuery({ queryKey: ["category-attributes", categoryId], queryFn: () => catalogApi.vendor.attributes(categoryId!), enabled: Boolean(categoryId) });
  const productAttrs = (attributes.data ?? []).filter((a) => a.level === "product");
  const variantAttrs = (attributes.data ?? []).filter((a) => a.level === "variant");
  const seed: Partial<FormVariant>[] = isNew ? [] : (product.data?.variants ?? []);
  const seedKey = `${productId}:${product.data?.updatedAt ?? ""}:${attributes.data ? categoryId : ""}`;
  const openRequests = pending.filter((r) => !r.status || ["pending", "under_review", "revision_required"].includes(r.status));
  const addPending = (r: Pending) => setPending((list) => [...list.filter((x) => x.id !== r.id), r]);
  const rule = useQuery({ queryKey: ["vendor-commission", categoryId, productId], queryFn: () => sellerToolsApi.commissionRule(categoryId!, isNew ? undefined : productId!), enabled: Boolean(categoryId) && Boolean(productId), staleTime: 60_000 });
  const submit = (asSubmit: boolean) => form.validateFields().then((values) => save.mutate({ values, submit: asSubmit })).catch(() => message.warning("Fix the highlighted fields first"));

  return <Drawer size={980} open={Boolean(productId)} onClose={onClose} forceRender title={isNew ? "New product" : "Edit product"} extra={<Space><Button onClick={() => submit(false)} loading={save.isPending}>Save draft</Button><Tooltip title={openRequests.length ? "Waiting for your catalog request to be approved: save as a draft for now" : undefined}><Button type="primary" disabled={openRequests.length > 0} onClick={() => submit(true)} loading={save.isPending}>Submit for review</Button></Tooltip></Space>}>
    {ai.data?.enabled && <Alert className="page-alert" type="info" showIcon icon={<FiZap />} message="Let AI write the title, description and tags from your notes" action={<Button size="small" type="primary" icon={<FiZap />} onClick={() => setAiOpen(true)}>Write with AI</Button>} />}
    {missing.length > 0 && <Alert className="page-alert" type="warning" showIcon closable onClose={() => setMissing([])} message="Shoppers will also want to know" description={<ul style={{ margin: 0, paddingLeft: 18 }}>{missing.map((m) => <li key={m}>{m}</li>)}</ul>} />}
    <Modal open={aiOpen} title="Write the listing with AI" okText="Write it" okButtonProps={{ disabled: notes.trim().length < 20, loading: writer.isPending }} onOk={() => writer.mutate()} onCancel={() => setAiOpen(false)}>
      <p className="modal-copy">Describe the product in your own words: what it is, size or weight, materials or ingredients, what makes it special. The assistant only uses what you write; it replaces the title, descriptions and tags in the form.</p>
      <Input.TextArea rows={7} maxLength={4000} showCount value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Homemade raw mango pickle, 500 g glass jar, cold-pressed mustard oil, no preservatives, medium spicy, made in small batches in Guntur…" />
    </Modal>
    <CatalogRequestModal target={requesting} categories={roots} onClose={() => setRequesting(null)}
      onCreated={(r) => { addPending({ ...r }); if (r.type === "category") form.setFieldsValue({ topCategoryId: undefined, categoryId: undefined }); if (r.type === "subcategory") form.setFieldsValue({ categoryId: undefined }); }}
      onUseExisting={(type, id) => { if (type === "brand") form.setFieldsValue({ brandSel: id }); else if (type === "category") form.setFieldsValue({ topCategoryId: id, categoryId: roots.find((c) => c.id === id)?.children?.length ? undefined : id }); else form.setFieldsValue({ categoryId: id }); }} />
    {!isNew && product.isLoading ? <Skeleton active paragraph={{ rows: 10 }} /> : <Form form={form} layout="vertical" requiredMark={false}>
      {product.data?.status === "rejected" && product.data.rejectionReason && <Alert className="page-alert" type="error" showIcon message="Changes requested" description={product.data.rejectionReason} />}
      <SectionTitle n={1} title="Basic information" hint="What it is, where it belongs and who makes it." />
      <Form.Item name="name" label="Product name" rules={[{ required: true, min: 2, max: 200 }]}><Input /></Form.Item>
      {pending.length > 0 && <Alert className="page-alert" type={openRequests.length ? "info" : "success"} showIcon message={openRequests.length ? "Waiting for the marketplace to approve" : "Catalog requests"}
        description={<Space orientation="vertical" size={2}>{pending.map((r) => <span key={r.id}><Tag color={REQUEST_STATUS_COLORS[(r.status ?? "pending") as CatalogRequestStatus]}>{(r.status ?? "new").replace("_", " ")}</Tag>{REQUEST_TYPE_LABELS[r.type]} “{r.name}” ({r.number}){r.adminNote ? ` — ${r.adminNote}` : ""}</span>)}
          {openRequests.length > 0 && <small>Save as a draft now. It is filled in automatically when approved; then submit it for review.</small>}</Space>} />}
      <div className="form-grid">
        <Form.Item label={<Space>Category <Button size="small" type="link" icon={<FiPlus />} onClick={() => setRequesting({ type: "category", productId: isNew ? undefined : productId!, productName: form.getFieldValue("name") })}>Request new</Button></Space>}>
          <Form.Item name="topCategoryId" noStyle rules={[{ required: !openRequests.some((r) => r.type === "category"), message: "Choose a category" }]}>
            <Select showSearch optionFilterProp="label" loading={categories.isLoading} placeholder="Select category" options={roots.map((c) => ({ value: c.id, label: c.name }))}
              onChange={(v: string) => { const node = roots.find((c) => c.id === v); form.setFieldsValue({ categoryId: node?.children?.length ? undefined : v }); }} />
          </Form.Item>
        </Form.Item>
        <Form.Item name="categoryId" label={<Space>Subcategory <Button size="small" type="link" icon={<FiPlus />} disabled={!topCategoryId} onClick={() => setRequesting({ type: "subcategory", parentId: topCategoryId, productId: isNew ? undefined : productId!, productName: form.getFieldValue("name") })}>Request new</Button></Space>}
          rules={[{ required: Boolean(top?.children?.length) && !openRequests.some((r) => r.type === "subcategory"), message: "Choose a subcategory" }]}
          extra={top && !top.children?.length ? "This category has no subcategories." : undefined}>
          <Select showSearch optionFilterProp="label" disabled={!top?.children?.length} placeholder={top?.children?.length ? "Select subcategory" : "—"} options={subOptions} />
        </Form.Item>
      </div>
      <div className="form-grid">
        <Form.Item name="brandSel" label={<Space>Brand <Button size="small" type="link" icon={<FiPlus />} onClick={() => setRequesting({ type: "brand", productId: isNew ? undefined : productId!, productName: form.getFieldValue("name") })}>Request new</Button></Space>}
          extra={restricted.length ? <span>Some brands are for authorised sellers only. <Button size="small" type="link" style={{ padding: 0 }} onClick={() => setRequesting({ type: "brand_authorization", brandId: restricted[0]!.id, brandName: restricted[0]!.name })}>Request authorization</Button></span> : "Homemade or local? Choose “Own brand” or “Unbranded / Generic”."}>
          <Select showSearch optionFilterProp="label" loading={brands.isLoading} options={brandOptions} placeholder="Select brand" />
        </Form.Item>
      </div>
      <Form.Item name="shortDescription" label="Short description"><Input maxLength={500} showCount /></Form.Item>
      <Form.Item name="description" label="Description" rules={[{ required: true, min: 10, max: 10000 }]}><Input.TextArea rows={6} showCount maxLength={10000} /></Form.Item>
      <div className="form-grid">
        <Form.Item name="tags" label="Product tags" extra="Use short discovery keywords. Reuse existing tags to keep filters consistent."><Select mode="tags" maxCount={20} tokenSeparators={[","]} options={tagOptions} placeholder="e.g. organic, homemade" /></Form.Item>
      </div>
      <SectionTitle n={2} title="Category details" hint="Loaded from the category you chose. Required ones must be filled before you submit." />
      {!categoryId ? <p className="modal-copy">Choose a category first.</p> : productAttrs.length > 0 ? <div className="form-grid">
        {productAttrs.map((a) => <AttributeField key={a.id} attr={a} name={["specs", a.key]} />)}
      </div> : <p className="modal-copy">This category has no extra details to fill in.</p>}
      <SectionTitle n={3} title="Images" hint="Gallery for the product page. You can give each variant its own image in step 4." />
      <Form.Item name="images" label="Images (first one is the cover)"><ImageInput folder="products" multiple max={10} /></Form.Item>
      <SectionTitle n={4} title="Variants, price and stock" hint="Each sellable combination gets its own SKU, price, stock and image." />
      {rule.data && <Alert className="page-alert" type="info" showIcon message={rule.data.mode === "markup" ? `Enter what you want to receive. Customers pay your price + ${commissionMath.describe(rule.data).replace(" added on top", "")} (never above MRP).` : `Enter the selling price. The marketplace keeps ${commissionMath.describe(rule.data)} on each sale.`} />}
      <VariantSection seed={seed} seedKey={seedKey} variantAttrs={variantAttrs} rule={rule.data} />
      <SectionTitle n={5} title="Shipping, tax and publishing" hint="How it reaches the shopper and how it is invoiced." />
      <div className="form-grid">
        <Form.Item name="taxRate" label="GST %" extra={<span>Rate missing? <Link to="/requests?new=tax_rate">Request it</Link></span>}>
          <Select showSearch loading={taxRates.isLoading} options={(taxRates.data?.rates ?? [0, 5, 12, 18, 28]).map((r) => ({ value: r, label: `${r}%` }))} />
        </Form.Item>
      <Form.Item name="hsnCode" label="HSN code" extra="Printed on GST invoices. 4, 6 or 8 digits (e.g. 2001 for pickles)." rules={[{ pattern: /^(\d{4}|\d{6}|\d{8})$/, message: "4, 6 or 8 digits" }]}><Input inputMode="numeric" maxLength={8} style={{ maxWidth: 200 }} /></Form.Item>
      </div>
      <Form.Item name="deliveryType" label="Delivery" initialValue="standard" extra="Local delivery only: fresh food, ice or anything that can't travel by courier. Customers outside your local pincodes (Store profile → Local delivery) can't order it.">
        <Radio.Group optionType="button" options={[{ value: "standard", label: "Courier (anywhere)" }, { value: "local", label: "Local delivery only" }]} />
      </Form.Item>
      <div className="variant-card">
        <Form.Item name="isCustomizable" label="Made to order (customizable)" valuePropName="checked" initialValue={false} extra="Shoppers describe what they want (name to print, size, colour…) and attach reference photos or PDFs. You see it on the order, and they can chat with you before buying.">
          <Switch />
        </Form.Item>
        {customizable && <>
          <Form.Item name="customizationHint" label="What should the shopper tell you?" extra="Shown above the form on your product page.">
            <Input.TextArea rows={2} maxLength={500} showCount placeholder="e.g. Name to print (max 12 letters), preferred colour, and a photo for the design" />
          </Form.Item>
          <Form.Item name="customizationRequired" label="Details required before adding to cart" valuePropName="checked" initialValue={false}>
            <Switch />
          </Form.Item>
        </>}
      </div>
      <Form.Item name="linkedProductIds" label="Linked products" extra="Up to 12 of your other products shown as “Goes well with” on this product's page (accessories, refills, bundles). Only live ones are shown to shoppers.">
        <Select mode="multiple" maxCount={12} allowClear showSearch optionFilterProp="label" loading={catalog.isLoading} options={linkOptions} placeholder="Search your products" />
      </Form.Item>
    </Form>}
  </Drawer>;
}
/** Numbered heading for one step of the listing form. */
function SectionTitle({ n, title, hint }: { n: number; title: string; hint: string }) {
  return <div className="editor-section"><span className="editor-step">{n}</span><div><h3>{title}</h3><p>{hint}</p></div></div>;
}

import { departments } from "../../config/departments";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Avatar, Button, Empty, Form, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Space, Switch, Table, Tag, message } from "../../ui";
import { FiAward, FiCheckCircle, FiEdit2, FiEyeOff, FiFolder, FiLayers, FiPlus, FiSearch, FiTag, FiTrash2 } from "react-icons/fi";
import { Link } from "react-router-dom";
import { adminApi, type Category } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { ImageInput, PageHero, QueryView } from "../../components/ui";
import { useCan } from "../../components/roles";

type Row = Category & { children?: Row[] };
type Visibility = "all" | "visible" | "hidden";
type CatalogView = "parents" | "subcategories" | "brands" | "tags";
type FormValues = Pick<Category, "name" | "parentId" | "imageUrl" | "position" | "isActive" | "returnReasons"> & { windowValue: number | null; windowUnit: "hours" | "days"; replacement: "inherit" | "yes" | "no" };
const RETURN_REASON_OPTIONS = [
  { value: "defective", label: "Defective or not working" }, { value: "damaged", label: "Arrived damaged" }, { value: "wrong_item", label: "Wrong item received" },
  { value: "expired", label: "Expired or near expiry" }, { value: "missing_item", label: "Item missing from package" }, { value: "not_as_described", label: "Not as described" },
  { value: "quality", label: "Quality not as expected" }, { value: "size_fit", label: "Size or fit" }, { value: "no_longer_needed", label: "No longer needed" }, { value: "other", label: "Other" },
];
/** Stored as hours (precise windows like 24 h for fresh food); shown in days when it divides evenly. */
const windowFields = (c: Partial<Category>): Pick<FormValues, "windowValue" | "windowUnit"> => {
  const hours = c.returnWindowHours ?? (c.returnWindowDays != null ? c.returnWindowDays * 24 : null);
  if (hours == null) return { windowValue: null, windowUnit: "days" };
  return hours > 0 && hours % 24 === 0 ? { windowValue: hours / 24, windowUnit: "days" } : { windowValue: hours, windowUnit: hours === 0 ? "days" : "hours" };
};
const toPayload = ({ windowValue, windowUnit, replacement, returnReasons, ...rest }: FormValues) => ({
  ...rest,
  returnWindowHours: windowValue == null ? null : windowUnit === "days" ? windowValue * 24 : windowValue,
  returnWindowDays: null,
  returnReasons: returnReasons?.length ? returnReasons : null,
  allowReplacement: replacement === "inherit" ? null : replacement === "yes",
});

const buildTree = (items: Category[]): Row[] => {
  const nodes = new Map<string, Row>(items.map((category) => [category.id, { ...category, children: [] }]));
  const roots: Row[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) parent.children!.push(node); else roots.push(node);
  }
  const sort = (rows: Row[]): Row[] => rows.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)).map((row) => ({ ...row, children: row.children?.length ? sort(row.children) : undefined }));
  return sort(roots);
};

const descendantIds = (all: Category[], id: string): Set<string> => {
  const found = new Set<string>([id]); let changed = true;
  while (changed) {
    changed = false;
    for (const item of all) if (item.parentId && found.has(item.parentId) && !found.has(item.id)) { found.add(item.id); changed = true; }
  }
  return found;
};

export default function Categories() {
  const client = useQueryClient(); const canManage = useCan("categories.manage"); const [form] = Form.useForm<FormValues>();
  const [search, setSearch] = useState(""); const [visibility, setVisibility] = useState<Visibility>("all");
  const [view, setView] = useState<CatalogView>("parents");
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const query = useQuery({ queryKey: ["categories"], queryFn: adminApi.categories.list, staleTime: 60_000 });
  const products = useQuery({ queryKey: ["catalog-attributes"], queryFn: () => adminApi.products.list({ page: 1, limit: 100, sort: "updated" }), staleTime: 60_000 });
  const all = query.data ?? [];
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return all.filter((category) => (!term || category.name.toLowerCase().includes(term) || category.slug.includes(term)) && (visibility === "all" || category.isActive === (visibility === "visible")));
  }, [all, search, visibility]);
  const rows = view === "parents" ? filtered.filter((category) => !category.parentId) : view === "subcategories" ? filtered.filter((category) => category.parentId) : search || visibility !== "all" ? filtered : buildTree(all);
  const roots = all.filter((category) => !category.parentId).length;
  const hidden = all.filter((category) => !category.isActive).length;
  const withImage = all.filter((category) => category.imageUrl).length;
  const attributeRows = useMemo(() => {
    const map = new Map<string, { key: string; name: string; products: number; live: number; vendors: Set<string> }>();
    for (const product of products.data?.items ?? []) {
      const values = view === "brands" ? (product.brand ? [product.brand] : []) : product.tags;
      for (const value of values) { const key = value.trim().toLowerCase(); if (!key) continue; const row = map.get(key) ?? { key, name: value.trim(), products: 0, live: 0, vendors: new Set<string>() }; row.products += 1; if (product.status === "active") row.live += 1; row.vendors.add(product.vendorId); map.set(key, row); }
    }
    const term = search.trim().toLowerCase(); return [...map.values()].filter((row) => !term || row.name.toLowerCase().includes(term)).sort((a, b) => b.products - a.products || a.name.localeCompare(b.name));
  }, [products.data, search, view]);
  const refresh = () => { client.invalidateQueries({ queryKey: ["categories"] }); client.invalidateQueries({ queryKey: ["product-category-tree"] }); client.invalidateQueries({ queryKey: ["category-tree"] }); };
  const close = () => { setEditing(null); form.resetFields(); };
  const save = useMutation({
    mutationFn: (values: FormValues) => editing?.id ? adminApi.categories.update(editing.id, toPayload(values)) : adminApi.categories.create(toPayload(values)),
    onSuccess: () => { message.success(editing?.id ? "Category updated" : "Category created"); close(); refresh(); },
    onError: (error) => message.error(getAuthError(error)),
  });
  const update = useMutation({ mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => adminApi.categories.update(id, { isActive }), onSuccess: (_, input) => { message.success(input.isActive ? "Category is visible" : "Category hidden from shop"); refresh(); }, onError: (error) => message.error(getAuthError(error)) });
  const remove = useMutation({ mutationFn: adminApi.categories.remove, onSuccess: () => { message.success("Category deleted"); refresh(); }, onError: (error) => message.error(getAuthError(error)) });
  const open = (category: Partial<Category>) => { setEditing(category); form.setFieldsValue({ name: "", parentId: null, imageUrl: null, position: 0, isActive: true, ...category, returnReasons: category.returnReasons ?? [], ...windowFields(category), replacement: category.allowReplacement == null ? "inherit" : category.allowReplacement ? "yes" : "no" }); };
  const excluded = editing?.id ? descendantIds(all, editing.id) : new Set<string>();
  const isSubcategoryForm = Boolean(editing?.parentId) || (!editing?.id && view === "subcategories");
  const parentOptions = all.filter((category) => !category.parentId && !excluded.has(category.id)).map((category) => ({ value: category.id, label: category.name }));

  const canTheme = useCan("settings.manage");
  const columns = [
    { title: "Category", render: (_: unknown, category: Row) => <div className="person-cell category-person"><Avatar shape="square" size={46} src={category.imageUrl} icon={<FiTag />} /><span><strong>{category.name}</strong><small>/{category.slug}</small></span></div> },
    { title: "Level", width: 110, render: (_: unknown, category: Row) => <Tag color={category.parentId ? "orange" : "gold"}>{category.parentId ? "Sub-category" : "Top level"}</Tag> },
    { title: "Children", width: 90, render: (_: unknown, category: Row) => all.filter((item) => item.parentId === category.id).length || "—" },
    { title: "Order", dataIndex: "position", width: 80 },
    { title: "Storefront", width: 120, render: (_: unknown, category: Row) => <Space><Switch size="small" checked={category.isActive} disabled={!canManage || update.isPending} onChange={(isActive) => update.mutate({ id: category.id, isActive })} /><span>{category.isActive ? "Visible" : "Hidden"}</span></Space> },
    ...(canTheme ? [{ title: "Page theme", width: 110, render: (_: unknown, category: Row) =>
      <Link to={`/site?tab=collections&category=${category.id}`} aria-label={`Customize theme for ${category.name}`}>Customize</Link> }] : []),
    ...(canManage ? [{ title: "Actions", width: 150, render: (_: unknown, category: Row) => <Space>
      <Button size="small" icon={<FiPlus />} onClick={() => open({ parentId: category.id })} aria-label={`Add a sub-category to ${category.name}`} />
      <Button size="small" icon={<FiEdit2 />} onClick={() => open(category)} aria-label={`Edit ${category.name}`} />
      <Popconfirm title={`Delete ${category.name}?`} description="Categories containing products or children cannot be deleted. You can hide them instead." okText="Delete" okButtonProps={{ danger: true }} onConfirm={() => remove.mutate(category.id)}><Button size="small" danger loading={remove.isPending} icon={<FiTrash2 />} aria-label={`Delete ${category.name}`} /></Popconfirm>
    </Space> }] : []),
  ];
  const attributeColumns = [
    { title: view === "brands" ? "Brand" : "Product tag", render: (_: unknown, item: (typeof attributeRows)[number]) => <div className="person-cell category-person"><Avatar shape="square" icon={view === "brands" ? <FiAward /> : <FiTag />} /><span><strong>{item.name}</strong><small>{view === "brands" ? "Product manufacturer or label" : "Customer-facing discovery keyword"}</small></span></div> },
    { title: "Products", width: 110, dataIndex: "products" }, { title: "Live", width: 100, dataIndex: "live" }, { title: "Vendors", width: 100, render: (_: unknown, item: (typeof attributeRows)[number]) => item.vendors.size },
    { title: "Catalog", width: 130, render: (_: unknown, item: (typeof attributeRows)[number]) => <Link to={`/product/all_product?status=all&search=${encodeURIComponent(item.name)}`}>View products</Link> },
  ];

  const suggestions = departments.filter(d => !all.some(c => c.name.trim().toLowerCase() === d.label.toLowerCase()));
  return <div className="modern-page catalog-page">
    <PageHero kicker="Catalog structure" title="Categories" description="Build a clean storefront hierarchy, control visibility, and keep product discovery organised.">
      {canManage && (view === "parents" || view === "subcategories") && <Button type="primary" icon={<FiPlus />} onClick={() => open(view === "subcategories" ? { parentId: all.find((category) => !category.parentId)?.id } : {})}>{view === "subcategories" ? "New sub-category" : "New parent category"}</Button>}
    </PageHero>
    <div className="catalog-view-switch"><button className={view === "parents" ? "active" : ""} onClick={() => { setView("parents"); setSearch(""); }}><FiFolder /><span><strong>Parent categories</strong><small>Main storefront departments</small></span></button><button className={view === "subcategories" ? "active" : ""} onClick={() => { setView("subcategories"); setSearch(""); }}><FiLayers /><span><strong>Sub-categories</strong><small>Product groups inside a parent</small></span></button><Link to="/catalog/brands" className="catalog-view-link"><button type="button"><FiAward /><span><strong>Brands</strong><small>Master brand list →</small></span></button></Link><button className={view === "tags" ? "active" : ""} onClick={() => { setView("tags"); setSearch(""); }}><FiTag /><span><strong>Product tags</strong><small>Search and discovery keywords</small></span></button></div>
    <Alert className="catalog-explainer" type="info" showIcon message={view === "parents" ? "What is a parent category?" : view === "subcategories" ? "How sub-categories work" : view === "brands" ? "How brands are managed" : "How product tags are managed"} description={view === "parents" ? "A parent category is a top-level storefront department, such as Grocery or Beauty. It has no parent of its own and can contain several sub-categories." : view === "subcategories" ? "A sub-category belongs under one parent—for example, Snacks under Grocery. Vendors select the most specific category when listing a product." : view === "brands" ? "Brands come from product listings. Vendors enter their product brand; this view shows the shared values currently used across the marketplace." : "Tags are short product keywords such as organic, handmade, or vegan. Vendors add them to listings and customers use them for discovery."} />
    {canManage && view === "parents" && query.isSuccess && suggestions.length > 0 &&
      <section className="panel department-picker">
        <strong>Set up product and service categories</strong>
        <small>Choose a suggested name to review its settings before creating a category.</small>
        <div>{suggestions.map(d => <button type="button" key={d.value} onClick={() => open({ name: d.label })}>+ {d.label}</button>)}</div>
      </section>}
    <section className="catalog-summary-grid">
      <article><span><FiLayers /></span><div><small>Total categories</small><strong>{all.length}</strong><em>Across the full catalog</em></div></article>
      <article><span><FiFolder /></span><div><small>Top-level groups</small><strong>{roots}</strong><em>{all.length - roots} nested below them</em></div></article>
      <article><span><FiCheckCircle /></span><div><small>Storefront ready</small><strong>{all.length - hidden}</strong><em>{withImage} include imagery</em></div></article>
      <article className={hidden ? "attention" : ""}><span><FiEyeOff /></span><div><small>Hidden</small><strong>{hidden}</strong><em>Not shown to customers</em></div></article>
    </section>
      <article className="panel directory-panel catalog-directory">
      <div className="table-toolbar wrap catalog-toolbar">
        <Input prefix={<FiSearch />} placeholder="Search name or slug…" value={search} onChange={(event) => setSearch(event.target.value)} allowClear />
        {(view === "parents" || view === "subcategories") && <Segmented value={visibility} onChange={(value) => setVisibility(value as Visibility)} options={[{ value: "all", label: "All" }, { value: "visible", label: "Visible" }, { value: "hidden", label: "Hidden" }]} />}
      </div>
      {view === "parents" || view === "subcategories"
        ? <QueryView query={query} label="categories"><Table rowKey="id" columns={columns} dataSource={rows} loading={query.isFetching} pagination={{ pageSize: 15, hideOnSinglePage: true }} scroll={{ x: 800 }} locale={{ emptyText: <Empty description="No categories match these filters" /> }} /></QueryView>
        : <QueryView query={products} label={view}><Table rowKey="key" columns={attributeColumns} dataSource={attributeRows} loading={products.isFetching} pagination={{ pageSize: 15, hideOnSinglePage: true }} locale={{ emptyText: <Empty description={`No ${view} are used by products yet`} /> }} /></QueryView>}
    </article>
    <Modal title={editing?.id ? `Edit ${isSubcategoryForm ? "sub-category" : "parent category"}` : isSubcategoryForm ? "New sub-category" : "New parent category"} open={Boolean(editing)} onCancel={close} onOk={() => form.submit()} okText={editing?.id ? "Save changes" : isSubcategoryForm ? "Create sub-category" : "Create parent category"} confirmLoading={save.isPending} forceRender destroyOnHidden>
      <p className="modal-copy">{isSubcategoryForm ? "Choose the main parent category this product group belongs inside." : "This creates a main storefront department. It does not need another parent category."}</p>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(values) => save.mutate({ ...values, parentId: isSubcategoryForm ? values.parentId : null, imageUrl: values.imageUrl || null, position: values.position ?? 0, isActive: values.isActive ?? true })}>
        <Form.Item name="name" label="Category name" rules={[{ required: true, whitespace: true, message: "Enter a category name" }, { max: 80 }]}><Input autoFocus placeholder="e.g. Organic groceries" /></Form.Item>
        {isSubcategoryForm && <Form.Item name="parentId" label="Parent category" extra="The sub-category will appear inside this main storefront department." rules={[{ required: true, message: "Select a parent category" }]}><Select showSearch optionFilterProp="label" placeholder="Select parent category" options={parentOptions} /></Form.Item>}
        <Form.Item name="imageUrl" label="Category image" extra="Square images work best in storefront cards."><ImageInput folder="categories" /></Form.Item>
        <div className="form-grid">
          <Form.Item name="position" label="Display order"><InputNumber min={0} max={10000} precision={0} style={{ width: "100%" }} /></Form.Item>
          <Form.Item name="isActive" label="Visible in storefront" valuePropName="checked"><Switch checkedChildren="Visible" unCheckedChildren="Hidden" /></Form.Item>
        </div>
        <h4>Return policy</h4>
        <Form.Item label="Return window" extra="Empty = same as the parent category (or the marketplace default). 0 = not returnable. Fresh food: e.g. 24 hours."><Space.Compact style={{ width: "100%" }}>
          <Form.Item name="windowValue" noStyle><InputNumber min={0} max={2160} precision={0} placeholder="Inherit" style={{ width: "100%" }} /></Form.Item>
          <Form.Item name="windowUnit" noStyle><Select style={{ width: 120 }} options={[{ value: "hours", label: "hours" }, { value: "days", label: "days" }]} /></Form.Item>
        </Space.Compact></Form.Item>
        <Form.Item name="returnReasons" label="Reasons customers may choose" extra="Empty = all reasons (or the parent's list). For groceries, allow only damaged, expired, missing and wrong item."><Select mode="multiple" allowClear placeholder="All reasons" options={RETURN_REASON_OPTIONS} /></Form.Item>
        <Form.Item name="replacement" label="Customers can ask for a replacement instead of a refund"><Segmented options={[{ value: "inherit", label: "Inherit" }, { value: "yes", label: "Allowed" }, { value: "no", label: "Refund only" }]} /></Form.Item>
      </Form>
    </Modal>
  </div>;
}

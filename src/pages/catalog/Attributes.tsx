import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Empty, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag, message } from "../../ui";
import { FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";
import { adminApi } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { catalogApi, type CategoryAttribute } from "../../api/operations";
import { PageHero, QueryView } from "../../components/ui";
import { useCan } from "../../components/roles";

const TYPE_LABEL = { text: "Text", number: "Number", select: "List", boolean: "Yes / No" } as const;

/** Category-specific details sellers must (or may) fill in: size and colour for clothing, warranty for electronics… */
export default function Attributes() {
  const client = useQueryClient(); const canManage = useCan("categories.manage");
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [editing, setEditing] = useState<Partial<CategoryAttribute> | null>(null);
  const [form] = Form.useForm<Partial<CategoryAttribute> & { optionsText?: string }>();
  const categories = useQuery({ queryKey: ["categories"], queryFn: adminApi.categories.list });
  const q = useQuery({ queryKey: ["category-attributes-admin", categoryId], queryFn: () => catalogApi.admin.attributes(categoryId) });
  const type = Form.useWatch("type", form);
  const refresh = () => client.invalidateQueries({ queryKey: ["category-attributes-admin"] });
  const save = useMutation({
    mutationFn: ({ optionsText, ...v }: Partial<CategoryAttribute> & { optionsText?: string }) => {
      const body = { ...v, options: v.type === "select" ? (optionsText ?? "").split(",").map((x) => x.trim()).filter(Boolean) : [], unit: v.unit || undefined };
      return editing?.id ? catalogApi.admin.updateAttribute(editing.id, { ...body, categoryId: undefined, key: undefined }) : catalogApi.admin.createAttribute(body);
    },
    onSuccess: () => { message.success("Attribute saved"); setEditing(null); refresh(); }, onError: (e) => message.error(getAuthError(e)),
  });
  const remove = useMutation({ mutationFn: catalogApi.admin.deleteAttribute, onSuccess: refresh, onError: (e) => message.error(getAuthError(e)) });
  const open = (a: Partial<CategoryAttribute>) => { setEditing(a); form.setFieldsValue({ categoryId: a.categoryId ?? categoryId, key: a.key ?? "", label: a.label ?? "", level: a.level ?? "product", type: a.type ?? "text", optionsText: (a.options ?? []).join(", "), unit: a.unit ?? "", required: a.required ?? false, position: a.position ?? 0 }); };
  const catName = (id: string) => categories.data?.find((c) => c.id === id)?.name ?? "";
  return <div className="modern-page">
    <PageHero kicker="Catalog management" title="Product attributes" description="Details each category needs. Subcategories inherit their parent's attributes. Required ones must be filled before a product can be submitted.">
      {canManage && <Button type="primary" icon={<FiPlus />} onClick={() => open({})}>New attribute</Button>}
    </PageHero>
    <Alert className="page-alert" type="info" showIcon message="Product details vs. variant options" description="Product details (warranty, material, shelf life) apply to the whole listing. Variant options (size, colour, weight) differ per variant and are filled in each variant." />
    <article className="panel directory-panel">
      <div className="table-toolbar wrap"><Select allowClear showSearch optionFilterProp="label" style={{ minWidth: 260 }} placeholder="All categories" value={categoryId} onChange={setCategoryId} options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.parentId ? `${catName(c.parentId)} › ${c.name}` : c.name }))} /></div>
      <QueryView query={q} label="attributes">
        <Table rowKey="id" dataSource={q.data ?? []} pagination={false} locale={{ emptyText: <Empty description="No attributes yet" /> }} columns={[
          { title: "Attribute", render: (_: unknown, a: CategoryAttribute) => <span><strong>{a.label}</strong>{a.unit ? ` (${a.unit})` : ""}<br /><small className="modal-copy">{a.key}</small></span> },
          { title: "Category", render: (_: unknown, a: CategoryAttribute) => a.categoryName ?? catName(a.categoryId) },
          { title: "Applies to", render: (_: unknown, a: CategoryAttribute) => (a.level === "product" ? "Product" : "Each variant") },
          { title: "Type", render: (_: unknown, a: CategoryAttribute) => <span>{TYPE_LABEL[a.type]}{a.type === "select" && <><br /><small className="modal-copy">{a.options.join(", ")}</small></>}</span> },
          { title: "Required", render: (_: unknown, a: CategoryAttribute) => (a.required ? <Tag color="red">Required</Tag> : "Optional") },
          { title: "", render: (_: unknown, a: CategoryAttribute) => canManage && <Space><Button size="small" icon={<FiEdit2 />} onClick={() => open(a)} /><Popconfirm title="Delete this attribute?" onConfirm={() => remove.mutate(a.id)}><Button size="small" danger icon={<FiTrash2 />} /></Popconfirm></Space> },
        ]} />
      </QueryView>
    </article>
    <Modal open={Boolean(editing)} title={editing?.id ? `Edit ${editing.label}` : "New attribute"} onCancel={() => setEditing(null)} onOk={() => form.submit()} okText="Save" confirmLoading={save.isPending} forceRender destroyOnHidden>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
        <Form.Item name="categoryId" label="Category" rules={[{ required: true }]}><Select disabled={Boolean(editing?.id)} showSearch optionFilterProp="label" options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.parentId ? `${catName(c.parentId)} › ${c.name}` : c.name }))} /></Form.Item>
        <div className="form-grid">
          <Form.Item name="label" label="Label" rules={[{ required: true, max: 60 }]}><Input placeholder="e.g. Warranty" onChange={(e) => { if (!editing?.id) form.setFieldValue("key", e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "a$1").slice(0, 40)); }} /></Form.Item>
          <Form.Item name="key" label="Key" rules={[{ required: true, pattern: /^[a-z][a-z0-9_]{1,39}$/, message: "lowercase letters, digits, _" }]}><Input disabled={Boolean(editing?.id)} /></Form.Item>
          <Form.Item name="level" label="Applies to"><Select options={[{ value: "product", label: "The product" }, { value: "variant", label: "Each variant (size, colour…)" }]} /></Form.Item>
          <Form.Item name="type" label="Type"><Select options={Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label }))} /></Form.Item>
        </div>
        {type === "select" && <Form.Item name="optionsText" label="Options (comma separated)" rules={[{ required: true, message: "Add the allowed values" }]}><Input placeholder="S, M, L, XL" /></Form.Item>}
        <div className="form-grid">
          <Form.Item name="unit" label="Unit (optional)"><Input maxLength={20} placeholder="e.g. months, g" /></Form.Item>
          <Form.Item name="position" label="Order"><InputNumber min={0} max={1000} /></Form.Item>
          <Form.Item name="required" label="Required" valuePropName="checked"><Switch /></Form.Item>
        </div>
      </Form>
    </Modal>
  </div>;
}

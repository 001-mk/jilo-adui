import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Avatar, Button, Drawer, Empty, Form, Input, Modal, Popconfirm, Segmented, Select, Space, Switch, Table, Tag, message } from "../../ui";
import { FiAward, FiEdit2, FiPlus, FiShield, FiTrash2 } from "react-icons/fi";
import { dateLabel } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { catalogApi, type MasterBrand } from "../../api/operations";
import { ImageInput, PageHero, QueryView } from "../../components/ui";
import { useCan } from "../../components/roles";

/** The master brand list. Sellers pick from it (or request new ones); only staff create brands. */
export default function Brands() {
  const client = useQueryClient(); const canManage = useCan("categories.manage");
  const [status, setStatus] = useState("all"); const [search, setSearch] = useState(""); const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Partial<MasterBrand> | null>(null); const [sellers, setSellers] = useState<MasterBrand | null>(null); const [deleting, setDeleting] = useState<MasterBrand | null>(null);
  const [form] = Form.useForm<Partial<MasterBrand>>();
  const params = { page, limit: 25, ...(status !== "all" ? { status } : {}), ...(search.trim() ? { search: search.trim() } : {}) };
  const q = useQuery({ queryKey: ["admin-brands", params], queryFn: () => catalogApi.admin.brands(params), placeholderData: (o) => o });
  const refresh = () => ["admin-brands", "admin-brands-all"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const save = useMutation({
    mutationFn: (v: Partial<MasterBrand>) => { const body = { ...v, logoUrl: v.logoUrl || undefined, website: v.website || undefined, description: v.description || undefined }; return editing?.id ? catalogApi.admin.updateBrand(editing.id, body) : catalogApi.admin.createBrand(body); },
    onSuccess: () => { message.success("Brand saved"); setEditing(null); refresh(); }, onError: (e) => message.error(getAuthError(e)),
  });
  const toggle = useMutation({ mutationFn: (b: MasterBrand) => catalogApi.admin.updateBrand(b.id, { isActive: !b.isActive }), onSuccess: refresh, onError: (e) => message.error(getAuthError(e)) });
  const open = (b: Partial<MasterBrand>) => { setEditing(b); form.setFieldsValue({ name: b.name ?? "", description: b.description ?? "", logoUrl: b.logoUrl ?? undefined, website: b.website ?? "", requiresAuthorization: b.requiresAuthorization ?? false }); };
  return <div className="modern-page">
    <PageHero kicker="Catalog management" title="Brands" description="One spelling per brand, checked before it goes live. Restricted brands can only be listed by sellers you authorise (official dealers, distributors, the brand owner).">
      {canManage && <Button type="primary" icon={<FiPlus />} onClick={() => open({})}>New brand</Button>}
    </PageHero>
    <article className="panel directory-panel">
      <div className="table-toolbar wrap">
        <Input.Search allowClear placeholder="Search brands" style={{ maxWidth: 260 }} onSearch={(v) => { setSearch(v); setPage(1); }} />
        <Segmented value={status} onChange={(v) => { setStatus(String(v)); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
      </div>
      <QueryView query={q} label="brands">
        <Table rowKey="id" dataSource={(q.data?.items ?? []).filter((b) => b.kind !== "own")} loading={q.isFetching} locale={{ emptyText: <Empty description="No brands" /> }}
          pagination={{ current: page, pageSize: 25, total: q.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
            { title: "Brand", render: (_: unknown, b: MasterBrand) => <div className="person-cell"><Avatar shape="square" src={b.logoUrl} icon={<FiAward />} /><span><strong>{b.name}</strong><small>{b.kind === "generic" ? "Built in: products without a brand" : b.website ?? b.description ?? ""}</small></span></div> },
            { title: "Live products", dataIndex: "products", width: 110 },
            { title: "Sellers", render: (_: unknown, b: MasterBrand) => b.requiresAuthorization ? <Button size="small" icon={<FiShield />} onClick={() => setSellers(b)}>Authorised only</Button> : <Tag>Anyone</Tag> },
            { title: "Added", render: (_: unknown, b: MasterBrand) => dateLabel(b.createdAt) },
            { title: "Active", render: (_: unknown, b: MasterBrand) => <Switch size="small" checked={b.isActive} disabled={!canManage || b.kind === "generic"} onChange={() => toggle.mutate(b)} /> },
            { title: "", render: (_: unknown, b: MasterBrand) => canManage && b.kind === "brand" && <Space size={4}><Button size="small" aria-label={`Edit ${b.name}`} icon={<FiEdit2 />} onClick={() => open(b)} /><Button size="small" danger aria-label={`Delete ${b.name}`} icon={<FiTrash2 />} onClick={() => setDeleting(b)} /></Space> },
          ]} />
      </QueryView>
    </article>
    <Modal open={Boolean(editing)} title={editing?.id ? `Edit ${editing.name}` : "New brand"} onCancel={() => setEditing(null)} onOk={() => form.submit()} okText="Save" confirmLoading={save.isPending} forceRender destroyOnHidden>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
        <Form.Item name="name" label="Name" rules={[{ required: true, min: 2, max: 80 }]} extra={editing?.id ? "Renaming updates the brand on every product." : undefined}><Input maxLength={80} /></Form.Item>
        <Form.Item name="logoUrl" label="Logo"><ImageInput folder="categories" /></Form.Item>
        <Form.Item name="website" label="Official website" rules={[{ type: "url" }]}><Input placeholder="https://" /></Form.Item>
        <Form.Item name="description" label="Description"><Input.TextArea rows={3} maxLength={1000} /></Form.Item>
        <Form.Item name="requiresAuthorization" label="Only authorised sellers may list it" valuePropName="checked"><Switch /></Form.Item>
      </Form>
    </Modal>
    <BrandSellers brand={sellers} onClose={() => setSellers(null)} />
    <DeleteBrand brand={deleting} onClose={() => setDeleting(null)} onDeleted={refresh} />
  </div>;
}

type AuthRow = { id: string; storeName: string; approvedAt: string };

function BrandSellers({ brand, onClose }: { brand: MasterBrand | null; onClose: () => void }) {
  const client = useQueryClient(); const canManage = useCan("categories.manage");
  const q = useQuery({ queryKey: ["brand-authorizations", brand?.id], queryFn: () => catalogApi.admin.authorizations(brand!.id), enabled: Boolean(brand) });
  const revoke = useMutation({ mutationFn: (vendorId: string) => catalogApi.admin.revoke(brand!.id, vendorId), onSuccess: () => { message.success("Authorization removed"); client.invalidateQueries({ queryKey: ["brand-authorizations"] }); }, onError: (e) => message.error(getAuthError(e)) });
  return <Drawer size={520} open={Boolean(brand)} onClose={onClose} title={brand ? `Authorised sellers: ${brand.name}` : ""}>
    <p className="modal-copy">Sellers are added when you approve their brand or brand-authorization request.</p>
    <Table size="small" rowKey="id" loading={q.isLoading} dataSource={q.data ?? []} pagination={false} locale={{ emptyText: <Empty description="No authorised sellers yet" /> }} columns={[
      { title: "Store", dataIndex: "storeName" },
      { title: "Since", render: (_: unknown, a: AuthRow) => dateLabel(a.approvedAt) },
      { title: "", render: (_: unknown, a: AuthRow) => canManage && <Popconfirm title="Remove this seller's authorization? Their live listings stay until edited." onConfirm={() => revoke.mutate(a.id)}><Button size="small" danger>Remove</Button></Popconfirm> },
    ]} />
    <Space />
  </Drawer>;
}

/** Deletes a brand; products using it are moved to another brand first (never left without one). */
function DeleteBrand({ brand, onClose, onDeleted }: { brand: MasterBrand | null; onClose: () => void; onDeleted: () => void }) {
  const [moveTo, setMoveTo] = useState<string>(); const [search, setSearch] = useState("");
  const used = brand?.allProducts ?? brand?.products ?? 0;
  const targets = useQuery({ queryKey: ["admin-brands", "move-targets", search], queryFn: () => catalogApi.admin.brands({ page: 1, limit: 50, status: "active", ...(search.trim() ? { search: search.trim() } : {}) }), enabled: Boolean(brand) && used > 0 });
  const options = (targets.data?.items ?? []).filter((b) => b.id !== brand?.id && b.kind !== "own").map((b) => ({ value: b.id, label: b.kind === "generic" ? `${b.name} (built in)` : b.name }));
  const target = moveTo ?? (targets.data?.items ?? []).find((b) => b.kind === "generic")?.id;
  const remove = useMutation({
    mutationFn: () => catalogApi.admin.deleteBrand(brand!.id, used > 0 ? target : undefined),
    onSuccess: (r) => { message.success(r.moved ? `Brand deleted. ${r.moved} product${r.moved === 1 ? "" : "s"} moved to ${r.movedTo}.` : "Brand deleted"); close(); onDeleted(); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const close = () => { setMoveTo(undefined); setSearch(""); onClose(); };
  return <Modal open={Boolean(brand)} title={brand ? `Delete ${brand.name}?` : ""} onCancel={close} onOk={() => remove.mutate()} okText="Delete brand" okType="danger" confirmLoading={remove.isPending} okButtonProps={{ disabled: used > 0 && !target }}>
    {used > 0 ? <>
      <p className="modal-copy">{used} product{used === 1 ? " uses" : "s use"} this brand ({brand?.products ?? 0} live). {used === 1 ? "It moves" : "They move"} to the brand you choose, then the brand is deleted.</p>
      <Form layout="vertical"><Form.Item label="Move products to">
        <Select showSearch filterOption={false} onSearch={setSearch} loading={targets.isFetching} value={target} onChange={(v: string) => setMoveTo(v)} options={options} placeholder="Choose a brand" />
      </Form.Item></Form>
    </> : <p className="modal-copy">No products use this brand. It is removed from the list sellers pick from.</p>}
    <Alert type="info" showIcon message="This can't be undone" description="Open brand-authorization requests for it are closed; past requests keep its name. Only want to hide it for now? Turn it off with the Active switch instead." />
  </Modal>;
}

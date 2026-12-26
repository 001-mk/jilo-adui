import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Descriptions, Drawer, Dropdown, Empty, Input, Popconfirm, Segmented, Space, Table, Tag, Timeline, Upload, message } from "../../ui";
import { FiPlus, FiUpload } from "react-icons/fi";
import { dateLabel, vendorApi } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { catalogApi, REQUEST_STATUS_COLORS, REQUEST_TYPE_LABELS, type CatalogRequestRow, type CatalogRequestType } from "../../api/operations";
import CatalogRequestModal, { type RequestTarget } from "../../components/CatalogRequestModal";
import { PageHero, QueryView } from "../../components/ui";

/** Seller Hub: requests for new categories, subcategories, brands and brand authorizations. */
export default function MyCatalogRequests() {
  const client = useQueryClient(); const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "open"; const [page, setPage] = useState(1);
  const setStatus = (v: string) => { const n = new URLSearchParams(params); if (v === "open") n.delete("status"); else n.set("status", v); setParams(n, { replace: true }); };
  const revisions = useQuery({ queryKey: ["my-catalog-requests", "revision-count"], queryFn: () => catalogApi.vendor.requests({ page: 1, limit: 1, status: "revision_required" }) });
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const [target, setTarget] = useState<RequestTarget | null>(null);
  const query = { page, limit: 20, ...(status !== "all" ? { status } : {}) };
  const list = useQuery({ queryKey: ["my-catalog-requests", query], queryFn: () => catalogApi.vendor.requests(query), placeholderData: (o) => o });
  const categories = useQuery({ queryKey: ["category-tree"], queryFn: vendorApi.categories, staleTime: 5 * 60_000 });
  const refresh = () => ["my-catalog-requests", "my-catalog-request"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const add = (type: CatalogRequestType) => setTarget({ type });
  return <div className="modern-page">
    <PageHero kicker="Seller Hub" title="Catalog requests" description="Can't find the category, subcategory or brand for your product? Request it here. Products waiting for a request stay as drafts and are updated automatically when it is approved.">
      <Dropdown menu={{ items: (["category", "subcategory", "brand"] as CatalogRequestType[]).map((t) => ({ key: t, label: `New ${REQUEST_TYPE_LABELS[t].toLowerCase()}`, onClick: () => add(t) })) }}><Button type="primary" icon={<FiPlus />}>New request</Button></Dropdown>
    </PageHero>
    {(revisions.data?.total ?? 0) > 0 && status !== "revision_required" && <Alert className="page-alert" type="warning" showIcon message={`${revisions.data!.total} request${revisions.data!.total === 1 ? " needs" : "s need"} changes from you`} description="Your waiting products stay as drafts until you fix and resend them." action={<Button size="small" onClick={() => { setStatus("revision_required"); setPage(1); }}>Show</Button>} />}
    <article className="panel directory-panel">
      <div className="table-toolbar wrap"><Segmented value={status} onChange={(v) => { setStatus(String(v)); setPage(1); }} options={[{ value: "open", label: "Open" }, { value: "revision_required", label: revisions.data?.total ? `Needs changes (${revisions.data.total})` : "Needs changes" }, { value: "approved", label: "Approved" }, { value: "rejected", label: "Rejected" }, { value: "all", label: "All" }]} /></div>
      <QueryView query={list} label="requests">
        <Table rowKey="id" rowClassName="clickable-row" onRow={(r) => ({ onClick: () => setOpenId(r.id) })} dataSource={list.data?.items ?? []} loading={list.isFetching} locale={{ emptyText: <Empty description={status === "open" ? "No open requests. Missing a category or brand for a product? Use “New request”." : "No requests here"} /> }}
          pagination={{ current: page, pageSize: 20, total: list.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
            { title: "Request", render: (_: unknown, r: CatalogRequestRow) => <span><strong>{r.name}</strong>{r.parentName ? ` in ${r.parentName}` : ""}<br /><small className="modal-copy">{REQUEST_TYPE_LABELS[r.type]} · {r.number}</small></span> },
            { title: "Sent", render: (_: unknown, r: CatalogRequestRow) => dateLabel(r.createdAt) },
            { title: "Waiting products", dataIndex: "products" },
            { title: "Status", render: (_: unknown, r: CatalogRequestRow) => <span><Tag color={REQUEST_STATUS_COLORS[r.status]}>{r.status.replace("_", " ")}</Tag>{r.adminNote && ["revision_required", "rejected"].includes(r.status) && <><br /><small className="modal-copy">{r.adminNote}</small></>}</span> },
          ]} />
      </QueryView>
    </article>
    <CatalogRequestModal target={target} categories={(categories.data ?? []).map((c) => ({ id: c.id, name: c.name }))} onClose={() => setTarget(null)} onCreated={refresh} />
    <RequestDetail id={openId} onClose={() => { setOpenId(null); if (params.get("id")) { params.delete("id"); setParams(params, { replace: true }); } }} onChanged={refresh} />
  </div>;
}

function RequestDetail({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const q = useQuery({ queryKey: ["my-catalog-request", id], queryFn: () => catalogApi.vendor.get(id!), enabled: Boolean(id) });
  const r = q.data;
  const [reason, setReason] = useState(""); const [description, setDescription] = useState("");
  useEffect(() => { setReason(r?.reason ?? ""); setDescription(r?.description ?? ""); }, [r?.id, r?.reason, r?.description]);
  const onError = (e: unknown) => message.error(getAuthError(e));
  const update = useMutation({ mutationFn: () => catalogApi.vendor.update(id!, { reason: reason.trim(), description: description.trim() }), onSuccess: () => { message.success("Sent again for review"); q.refetch(); onChanged(); }, onError });
  const cancel = useMutation({ mutationFn: () => catalogApi.vendor.cancel(id!), onSuccess: () => { message.success("Request cancelled"); q.refetch(); onChanged(); }, onError });
  const upload = useMutation({ mutationFn: (f: File) => catalogApi.vendor.upload(id!, f), onSuccess: () => { message.success("Document added"); q.refetch(); }, onError });
  const open = r && ["pending", "under_review", "revision_required"].includes(r.status);
  return <Drawer size={620} open={Boolean(id)} onClose={onClose} title={r ? `${REQUEST_TYPE_LABELS[r.type]}: ${r.name}` : "Request"} extra={r && <Tag color={REQUEST_STATUS_COLORS[r.status]}>{r.status.replace("_", " ")}</Tag>}>
    {r && <Space orientation="vertical" size="large" style={{ width: "100%" }}>
      {r.status === "revision_required" && <Alert type="warning" showIcon message="The marketplace asked for changes" description={r.adminNote} />}
      {r.status === "rejected" && <Alert type="error" showIcon message="Not approved" description={r.adminNote} />}
      {r.status === "approved" && <Alert type="success" showIcon message={`Approved${r.resolvedCategoryName || r.resolvedBrandName ? `: “${r.resolvedCategoryName ?? r.resolvedBrandName}”` : ""}`} description="Your waiting drafts were updated. Open them, check them and submit for review." />}
      {r.status === "merged" && <Alert type="info" showIcon message={`Combined with request ${r.mergedIntoNumber}`} description="Another seller asked for the same thing. You will be notified when it is decided." />}
      <Descriptions size="small" column={1} bordered items={[
        { label: "Number", children: r.number },
        ...(r.parentName ? [{ label: "Parent category", children: r.parentName }] : []),
        { label: "Sample product", children: r.sampleProduct },
        { label: "Waiting products", children: r.products.length ? <Space orientation="vertical" size={2}>{r.products.map((p) => <Link key={p.id} to={`/product/all_product?id=${p.id}`}>{p.name}</Link>)}</Space> : "—" },
        ...(r.documents.length ? [{ label: "Documents", children: <Space orientation="vertical">{r.documents.map((d) => <a key={d.id} href={catalogApi.vendor.documentUrl(r.id, d.id)} target="_blank" rel="noreferrer">{d.fileName}</a>)}</Space> }] : []),
      ]} />
      {open && <Space orientation="vertical" style={{ width: "100%" }}>
        <Input.TextArea rows={3} maxLength={1000} showCount value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (at least 10 characters)" />
        <Input.TextArea rows={2} maxLength={1000} showCount value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why it's needed (at least 10 characters)" />
        <Space wrap>
          <Button type="primary" disabled={reason.trim().length < 10 || description.trim().length < 10} loading={update.isPending} onClick={() => update.mutate()}>{r.status === "revision_required" ? "Send again" : "Save changes"}</Button>
          <Upload accept="application/pdf,image/jpeg,image/png,image/webp" showUploadList={false} beforeUpload={(f) => { if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(f.type)) message.warning("Use a PDF, JPEG, PNG or WebP file"); else if (f.size > 8 * 1024 * 1024) message.warning("Files must be 8 MB or smaller"); else upload.mutate(f); return false; }}><Button icon={<FiUpload />} loading={upload.isPending}>Add document</Button></Upload>
          <Popconfirm title="Cancel this request?" onConfirm={() => cancel.mutate()}><Button danger>Cancel request</Button></Popconfirm>
        </Space>
      </Space>}
      <div><h4>History</h4><Timeline items={r.history.map((h) => ({ color: h.actorRole === "admin" ? "blue" : "gray", children: <span><strong>{h.action.replace(/_/g, " ")}</strong> · {dateLabel(h.createdAt, true)}{h.note && <><br /><small className="modal-copy">{h.note}</small></>}</span> }))} /></div>
    </Space>}
  </Drawer>;
}

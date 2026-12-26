import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Descriptions, Drawer, Empty, Image, Input, Modal, Segmented, Select, Space, Switch, Table, Tag, Timeline, message } from "../../ui";
import { FiAlertCircle, FiCheckCircle, FiClock, FiEye, FiGitMerge, FiLink, FiRotateCcw, FiXCircle } from "react-icons/fi";
import { adminApi, dateLabel } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { catalogApi, REQUEST_STATUS_COLORS, REQUEST_TYPE_LABELS, type CatalogDecision, type CatalogRequestDetail, type CatalogRequestRow, type CatalogRequestStatus, type CatalogRequestType } from "../../api/operations";
import { PageHero, QueryView } from "../../components/ui";
import { useCan } from "../../components/roles";

type TypeFilter = CatalogRequestType | "all";
const STATUS_LABEL: Record<CatalogRequestStatus, string> = { pending: "Pending", under_review: "Under review", revision_required: "Revision required", approved: "Approved", rejected: "Rejected", merged: "Merged", cancelled: "Cancelled" };

/** Staff review of seller requests for new categories, subcategories, brands and brand authorizations. */
export default function CatalogRequests() {
  const [params, setParams] = useSearchParams();
  const [type, setType] = useState<TypeFilter>((params.get("type") as TypeFilter) || "all");
  const [status, setStatus] = useState(params.get("status") || "open");
  const [search, setSearch] = useState(""); const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const query = { page, limit: 20, ...(type !== "all" ? { type } : {}), ...(status !== "all" ? { status } : {}), ...(search.trim() ? { search: search.trim() } : {}) };
  const list = useQuery({ queryKey: ["catalog-requests", query], queryFn: () => catalogApi.admin.requests(query), placeholderData: (o) => o });
  const stats = useQuery({ queryKey: ["catalog-request-stats"], queryFn: catalogApi.admin.stats });
  const s = stats.data;
  const close = () => { setOpenId(null); if (params.get("id")) { params.delete("id"); setParams(params, { replace: true }); } };
  return <div className="modern-page">
    <PageHero kicker="Catalog management" title="Catalog requests" description="Sellers ask for categories, subcategories and brands that don't exist yet, or for permission to sell a restricted brand. Approve, edit and approve, map to an existing entry, merge duplicates, ask for changes or reject." />
    <section className="catalog-summary-grid">
      <article className={s?.pending ? "attention" : ""}><span><FiClock /></span><div><small>Pending</small><strong>{s?.pending ?? 0}</strong><em>Waiting for review</em></div></article>
      <article><span><FiCheckCircle /></span><div><small>Approved</small><strong>{s?.approved ?? 0}</strong><em>Incl. mapped to existing</em></div></article>
      <article><span><FiXCircle /></span><div><small>Rejected</small><strong>{s?.rejected ?? 0}</strong><em>{s?.merged ?? 0} merged as duplicates</em></div></article>
      <article className={s?.revisionRequired ? "attention" : ""}><span><FiRotateCcw /></span><div><small>Revision required</small><strong>{s?.revisionRequired ?? 0}</strong><em>Waiting for the seller</em></div></article>
    </section>
    <article className="panel directory-panel">
      <div className="table-toolbar wrap">
        <Segmented value={type} onChange={(v) => { setType(v as TypeFilter); setPage(1); }} options={[{ value: "all", label: "All" }, ...(["category", "subcategory", "brand", "brand_authorization"] as CatalogRequestType[]).map((t) => ({ value: t, label: `${REQUEST_TYPE_LABELS[t]}${s?.openByType[t] ? ` (${s.openByType[t]})` : ""}` }))]} />
        <Select value={status} style={{ minWidth: 170 }} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "open", label: "Open" }, { value: "closed", label: "Closed" }, { value: "all", label: "All statuses" }, ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))]} />
        <Input.Search allowClear placeholder="Name, number or store" style={{ maxWidth: 260 }} onSearch={(v) => { setSearch(v); setPage(1); }} />
      </div>
      <QueryView query={list} label="requests">
        <Table rowKey="id" rowClassName="clickable-row" onRow={(r) => ({ onClick: () => setOpenId(r.id) })} dataSource={list.data?.items ?? []} loading={list.isFetching} scroll={{ x: 900 }} locale={{ emptyText: <Empty description="No requests here" /> }}
          pagination={{ current: page, pageSize: 20, total: list.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
            { title: "Request", render: (_: unknown, r: CatalogRequestRow) => <span><strong>{r.name}</strong>{r.parentName && <small className="modal-copy"> in {r.parentName}</small>}<br /><small className="modal-copy">{r.number}</small></span> },
            { title: "Type", render: (_: unknown, r: CatalogRequestRow) => <Tag>{REQUEST_TYPE_LABELS[r.type]}</Tag> },
            { title: "Seller", render: (_: unknown, r: CatalogRequestRow) => <span>{r.storeName}{r.alsoRequested > 0 && <><br /><small className="modal-copy">+{r.alsoRequested} more asked</small></>}</span> },
            { title: "Waiting products", dataIndex: "products", width: 120 },
            { title: "Sent", render: (_: unknown, r: CatalogRequestRow) => dateLabel(r.createdAt) },
            { title: "Status", render: (_: unknown, r: CatalogRequestRow) => <Space size={4}><Tag color={REQUEST_STATUS_COLORS[r.status]}>{STATUS_LABEL[r.status]}</Tag>{r.mapped && <Tag icon={<FiLink />}>mapped</Tag>}</Space> },
            { title: "", render: (_: unknown, r: CatalogRequestRow) => <Button size="small" icon={<FiEye />} onClick={(e) => { e.stopPropagation(); setOpenId(r.id); }}>Review</Button> },
          ]} />
      </QueryView>
    </article>
    <RequestDrawer id={openId} onClose={close} />
  </div>;
}

function RequestDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const client = useQueryClient(); const canDecide = useCan("categories.manage");
  const q = useQuery({ queryKey: ["catalog-request", id], queryFn: () => catalogApi.admin.get(id!), enabled: Boolean(id) });
  const r = q.data;
  const isCategory = r?.type === "category" || r?.type === "subcategory";
  const similar = useQuery({ queryKey: ["catalog-similar", r?.id], queryFn: () => catalogApi.admin.similar(r!.type === "brand" ? "brand" : (r!.type as "category" | "subcategory"), r!.name, r!.parentId ?? undefined), enabled: Boolean(r) && r!.type !== "brand_authorization" });
  const categories = useQuery({ queryKey: ["categories"], queryFn: adminApi.categories.list, enabled: Boolean(r) && isCategory });
  const brands = useQuery({ queryKey: ["admin-brands-all"], queryFn: () => catalogApi.admin.brands({ limit: 100, status: "active" }), enabled: r?.type === "brand" });
  const others = useQuery({ queryKey: ["catalog-merge-targets", r?.type], queryFn: () => catalogApi.admin.requests({ type: r!.type, status: "open", limit: 100 }), enabled: Boolean(r) });
  const [mode, setMode] = useState<CatalogDecision["action"] | null>(null);
  const [form, setForm] = useState<CatalogDecision>({ action: "approve" });
  useEffect(() => { setMode(null); }, [id]);
  const open = (action: CatalogDecision["action"]) => { setMode(action); setForm({ action, name: r?.name, parentId: r?.parentId ?? undefined, description: r?.description, requiresAuthorization: false }); };
  const decide = useMutation({
    mutationFn: (d: CatalogDecision) => catalogApi.admin.decide(id!, d),
    onSuccess: (_, d) => { message.success({ approve: "Approved: linked drafts updated", map: "Mapped: linked drafts updated", merge: "Merged into the other request", revision: "Seller asked for changes", reject: "Rejected; the seller was told why", review: "Marked as under review" }[d.action]); setMode(null); ["catalog-request", "catalog-requests", "catalog-request-stats", "categories", "admin-brands-all"].forEach((k) => client.invalidateQueries({ queryKey: [k] })); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const openStatus = r && ["pending", "under_review", "revision_required"].includes(r.status);
  const exact = similar.data?.existing.find((e) => e.exact);
  return <Drawer size={720} open={Boolean(id)} onClose={onClose} title={r ? `${REQUEST_TYPE_LABELS[r.type]} request ${r.number}` : "Request"} extra={r && <Tag color={REQUEST_STATUS_COLORS[r.status]}>{STATUS_LABEL[r.status]}</Tag>}>
    {r && <Space orientation="vertical" size="large" style={{ width: "100%" }}>
      {exact && openStatus && <Alert type="warning" showIcon icon={<FiAlertCircle />} message={`“${exact.name}” already exists`} description="Map this request to it instead of creating a duplicate." />}
      <Descriptions size="small" column={1} bordered items={[
        { label: "Name", children: <strong>{r.name}</strong> },
        ...(r.parentName ? [{ label: "Parent category", children: r.parentName }] : []),
        ...(r.brandName ? [{ label: "Brand", children: r.brandName }] : []),
        { label: "Seller", children: <span>{r.storeName}{r.requesters.length > 0 && <> · also asked by {r.requesters.map((x) => x.storeName).join(", ")}</>}</span> },
        { label: "Description", children: <span className="pre-wrap">{r.description}</span> },
        { label: "Sample product", children: r.sampleProduct },
        { label: "Reason", children: <span className="pre-wrap">{r.reason}</span> },
        ...(r.website ? [{ label: "Website", children: <a href={r.website} target="_blank" rel="noopener noreferrer nofollow">{r.website}</a> }] : []),
        ...(r.imageUrl ? [{ label: r.type === "brand" ? "Logo" : "Image", children: <Image src={r.imageUrl} width={96} /> }] : []),
        ...(r.documents.length ? [{ label: "Documents", children: <Space orientation="vertical">{r.documents.map((d) => <a key={d.id} href={catalogApi.admin.documentUrl(r.id, d.id)} target="_blank" rel="noreferrer">{d.fileName}</a>)}</Space> }] : []),
        { label: "Waiting products", children: r.products.length ? r.products.map((p) => p.name).join(", ") : "—" },
        ...(r.resolvedCategoryName || r.resolvedBrandName ? [{ label: "Result", children: r.resolvedCategoryName ?? r.resolvedBrandName }] : []),
        ...(r.mergedIntoNumber ? [{ label: "Merged into", children: r.mergedIntoNumber }] : []),
        ...(r.adminNote ? [{ label: "Note to seller", children: r.adminNote }] : []),
      ]} />
      {similar.data && (similar.data.existing.length > 0 || similar.data.requests.length > 1) && <div><h4>Similar</h4><Space wrap>
        {similar.data.existing.map((e) => <Tag key={e.id} color={e.exact ? "red" : "gold"}>{e.name}{e.parentName ? ` (${e.parentName})` : ""}</Tag>)}
        {similar.data.requests.filter((x) => x.id !== r.id).map((x) => <Tag key={x.id} color="blue">{x.number}: {x.name}</Tag>)}
      </Space></div>}

      {openStatus && canDecide && !mode && <Space wrap>
        <Button type="primary" icon={<FiCheckCircle />} onClick={() => open("approve")}>{r.type === "brand_authorization" ? "Authorise seller" : "Approve…"}</Button>
        {r.type !== "brand_authorization" && <Button icon={<FiLink />} onClick={() => open("map")}>Map to existing…</Button>}
        <Button icon={<FiGitMerge />} onClick={() => open("merge")}>Merge…</Button>
        <Button icon={<FiRotateCcw />} onClick={() => open("revision")}>Ask for changes…</Button>
        <Button danger icon={<FiXCircle />} onClick={() => open("reject")}>Reject…</Button>
        {r.status === "pending" && <Button type="text" loading={decide.isPending} onClick={() => decide.mutate({ action: "review" })}>Mark under review</Button>}
      </Space>}

      {mode && <section className="panel" style={{ padding: 16 }}>
        {mode === "approve" && r.type !== "brand_authorization" && <Space orientation="vertical" style={{ width: "100%" }}>
          <h4>Approve (edit before approving if needed)</h4>
          <Input addonBefore="Name" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          {r.type === "subcategory" && <Select style={{ width: "100%" }} showSearch optionFilterProp="label" value={form.parentId} onChange={(v) => setForm({ ...form, parentId: v })} options={(categories.data ?? []).filter((c) => !c.parentId && c.isActive).map((c) => ({ value: c.id, label: `Parent: ${c.name}` }))} />}
          {r.type === "brand" && <Space><Switch checked={form.requiresAuthorization} onChange={(v) => setForm({ ...form, requiresAuthorization: v })} /><span>Only authorised sellers may use this brand (the requesting sellers are authorised)</span></Space>}
        </Space>}
        {mode === "approve" && r.type === "brand_authorization" && <p>Allow {r.storeName} to list “{r.brandName}”. Check the documents above first.</p>}
        {mode === "map" && <Space orientation="vertical" style={{ width: "100%" }}>
          <h4>Map to an existing {isCategory ? "category" : "brand"}</h4>
          {isCategory
            ? <Select style={{ width: "100%" }} showSearch optionFilterProp="label" placeholder="Choose category" value={form.categoryId} onChange={(v) => setForm({ ...form, categoryId: v })} options={(categories.data ?? []).filter((c) => c.isActive).map((c) => ({ value: c.id, label: c.name }))} />
            : <Select style={{ width: "100%" }} showSearch optionFilterProp="label" placeholder="Choose brand" value={form.brandId} onChange={(v) => setForm({ ...form, brandId: v })} options={(brands.data?.items ?? []).filter((b) => b.kind === "brand").map((b) => ({ value: b.id, label: b.name }))} />}
          <small className="modal-copy">The seller&apos;s waiting drafts are moved to it.</small>
        </Space>}
        {mode === "merge" && <Space orientation="vertical" style={{ width: "100%" }}>
          <h4>Merge into another open request</h4>
          <Select style={{ width: "100%" }} placeholder="The request this one duplicates" value={form.mergeIntoId} onChange={(v) => setForm({ ...form, mergeIntoId: v })} options={(others.data?.items ?? []).filter((x) => x.id !== r.id).map((x) => ({ value: x.id, label: `${x.number}: ${x.name} (${x.storeName})` }))} />
        </Space>}
        <Input.TextArea style={{ marginTop: 10 }} rows={3} maxLength={1000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })}
          placeholder={mode === "reject" ? "Reason (sent to the seller), e.g. Restricted trademark: brand-owner authorization needed" : mode === "revision" ? "What should the seller change or add?" : "Note to the seller (optional)"} />
        <Space style={{ marginTop: 10 }}>
          <Button type="primary" danger={mode === "reject"} loading={decide.isPending}
            disabled={((mode === "reject" || mode === "revision") && (form.note ?? "").trim().length < 5) || (mode === "map" && !form.categoryId && !form.brandId) || (mode === "merge" && !form.mergeIntoId)}
            onClick={() => Modal.confirm({ title: "Confirm decision?", content: "The seller is notified by email and in Seller Hub.", onOk: () => decide.mutateAsync({ ...form, action: mode, note: form.note?.trim() || undefined, name: mode === "approve" ? form.name?.trim() : undefined, parentId: mode === "approve" && r.type === "subcategory" ? form.parentId : undefined, description: undefined }) })}>
            Confirm
          </Button>
          <Button onClick={() => setMode(null)}>Back</Button>
        </Space>
      </section>}

      <div><h4>History</h4><Timeline items={r.history.map((h) => ({ color: h.actorRole === "admin" ? "blue" : "gray", children: <span><strong>{h.action.replace(/_/g, " ")}</strong> · {h.actor || (h.actorRole === "admin" ? "Staff" : "Seller")} · {dateLabel(h.createdAt, true)}{h.note && <><br /><small className="modal-copy">{h.note}</small></>}</span> }))} /></div>
      {r.products.length > 0 && <Link to={`/product/all_product?search=${encodeURIComponent(r.products[0]!.name)}`}>Open waiting products</Link>}
    </Space>}
  </Drawer>;
}

export type { CatalogRequestDetail };

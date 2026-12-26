import { useDeferredValue, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Avatar, Button, Dropdown, Input, Modal, Select, Space, Table, Tag, Tooltip, message } from "../../ui";
import { FiCheck, FiCopy, FiDownload, FiMoreHorizontal, FiSearch, FiShoppingBag } from "react-icons/fi";
import { marketplaceApi } from "../../api/marketplace";
import { dateLabel, exportCsv, opsApi, type VendorDetail, type VendorSort } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { PageHero, QueryView, StatusTag } from "../../components/ui";
import { useCan } from "../../components/roles";
import VendorDrawer, { type Decision } from "./VendorDrawer";

type StatusKey = "all" | VendorDetail["status"];
const TABS: { key: StatusKey; label: string; hint: string }[] = [
  { key: "pending", label: "Awaiting review", hint: "New applications to approve or reject" },
  { key: "approved", label: "Live stores", hint: "Selling on the marketplace" },
  { key: "suspended", label: "Suspended", hint: "Hidden from the shop" },
  { key: "rejected", label: "Rejected", hint: "Applications that were declined" },
  { key: "all", label: "All stores", hint: "Every application" },
];
const SORTS: { value: VendorSort; label: string }[] = [{ value: "newest", label: "Newest first" }, { value: "oldest", label: "Oldest first" }, { value: "name", label: "Store name A–Z" }, { value: "commission", label: "Highest commission" }];
// One-click reasons; the vendor receives the text by email.
const REASONS: Record<Decision["action"], string[]> = {
  reject: ["Incomplete store details or pickup address", "Products are not permitted on the marketplace", "Could not verify the business (GSTIN / contact)", "Duplicate application for an existing store"],
  suspend: ["Repeated order cancellations", "Customer complaints under investigation", "Prohibited or counterfeit products listed", "Requested by the seller"],
};

export default function Vendors() {
  const client = useQueryClient(); const canManage = useCan("vendors.manage");
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(""); const term = useDeferredValue(search);
  const [status, setStatus] = useState<StatusKey>((params.get("status") as StatusKey) || "pending");
  const [sort, setSort] = useState<VendorSort>("newest"); const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [decision, setDecision] = useState<Decision>(); const [reason, setReason] = useState("");
  const open = params.get("id");
  const setOpen = (id: string | null) => { if (id) params.set("id", id); else params.delete("id"); setParams(params, { replace: true }); };

  const stats = useQuery({ queryKey: ["vendor-stats"], queryFn: opsApi.vendorStats });
  const query_ = { page, limit: 10, sort, ...(term ? { search: term } : {}), ...(status !== "all" ? { status } : {}) };
  const query = useQuery({ queryKey: ["vendors", query_], queryFn: () => opsApi.vendors(query_), placeholderData: (old) => old });
  const refresh = () => ["vendors", "vendor", "vendor-stats", "vendor-summary", "dashboard"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const onError = (e: unknown) => message.error(getAuthError(e));

  const decide = useMutation({
    mutationFn: ({ id, action }: { id: string; action: Decision["action"] }) => (action === "reject" ? marketplaceApi.rejectVendor(id, reason.trim()) : marketplaceApi.suspendVendor(id, reason.trim())),
    onSuccess: (_, { action }) => { message.success(action === "reject" ? "Application rejected" : "Store suspended"); setDecision(undefined); setReason(""); refresh(); },
    onError,
  });
  const approve = useMutation({ mutationFn: marketplaceApi.approveVendor, onSuccess: () => { message.success("Store approved — the owner can now sign in to the Seller Hub"); refresh(); }, onError });
  const bulkApprove = useMutation({
    mutationFn: async (ids: string[]) => {
      const results = await Promise.allSettled(ids.map((id) => marketplaceApi.approveVendor(id)));
      return { ok: results.filter((r) => r.status === "fulfilled").length, failed: results.filter((r) => r.status === "rejected").length };
    },
    onSuccess: ({ ok, failed }) => { message[failed ? "warning" : "success"](`${ok} store${ok === 1 ? "" : "s"} approved${failed ? `, ${failed} failed` : ""}`); setSelected([]); refresh(); },
  });

  const counts = stats.data;
  const applyLink = `${window.location.origin}/vendor/apply`;
  const columns = [
    { title: "Store", render: (_: unknown, v: VendorDetail) => <div className="person-cell"><Avatar shape="square" src={v.logoUrl} icon={<FiShoppingBag />} /><span><strong>{v.storeName}</strong><small>{v.contactEmail}</small></span></div> },
    { title: "Contact", render: (_: unknown, v: VendorDetail) => <span>{v.contactPhone}<br /><small className="modal-copy">{[v.address?.city, v.address?.state].filter(Boolean).join(", ") || "—"}</small></span> },
    { title: "Commission", width: 110, render: (_: unknown, v: VendorDetail) => `${v.commissionRate}%` },
    {
      title: "Readiness", render: (_: unknown, v: VendorDetail) => (
        <Space size={4} wrap>
          <Tooltip title={v.gstin ? `GSTIN ${v.gstin}` : "No GSTIN on file"}><Tag color={v.gstin ? "green" : "default"}>GST</Tag></Tooltip>
          <Tooltip title={v.bankAccountLast4 ? `Bank •••• ${v.bankAccountLast4}` : "No payout bank account"}><Tag color={v.bankAccountLast4 ? "green" : "orange"}>Bank</Tag></Tooltip>
          <Tooltip title={v.logoUrl ? "Logo uploaded" : "No logo"}><Tag color={v.logoUrl ? "green" : "default"}>Logo</Tag></Tooltip>
        </Space>
      ),
    },
    { title: status === "approved" ? "Live since" : "Applied", width: 130, render: (_: unknown, v: VendorDetail) => dateLabel(status === "approved" && v.approvedAt ? v.approvedAt : v.createdAt) },
    { title: "Status", width: 120, render: (_: unknown, v: VendorDetail) => (v.statusReason ? <Tooltip title={v.statusReason}><span><StatusTag value={v.status} /></span></Tooltip> : <StatusTag value={v.status} />) },
    {
      title: "", width: 55, render: (_: unknown, v: VendorDetail) => (
        <span onClick={(e) => e.stopPropagation()}>
          <Dropdown trigger={["click"]} menu={{ items: [
            { key: "view", label: "Open details", onClick: () => setOpen(v.id) },
            { key: "email", label: "Email the store", onClick: () => window.open(`mailto:${v.contactEmail}`) },
            ...(canManage ? [
              { type: "divider" as const },
              { key: "approve", label: v.status === "pending" ? "Approve store" : "Reinstate store", disabled: v.status === "approved", onClick: () => approve.mutate(v.id) },
              { key: "reject", label: "Reject application", danger: true, disabled: v.status !== "pending", onClick: () => setDecision({ vendor: v, action: "reject" }) },
              { key: "suspend", label: "Suspend store", danger: true, disabled: v.status !== "approved", onClick: () => setDecision({ vendor: v, action: "suspend" }) },
            ] : []),
          ] }}><Button type="text" icon={<FiMoreHorizontal />} aria-label="Actions" /></Dropdown>
        </span>
      ),
    },
  ];

  return (
    <div className="modern-page">
      <PageHero kicker="Marketplace partners" title="Vendor network" description="Review applications, keep stores healthy, and set what each store pays the marketplace.">
        <Tooltip title="Share this link with businesses that want to sell on the marketplace"><Button icon={<FiCopy />} onClick={() => navigator.clipboard.writeText(applyLink).then(() => message.success("Seller sign-up link copied"))}>Seller sign-up link</Button></Tooltip>
        <Button icon={<FiDownload />} onClick={() => exportCsv("vendors.csv", (query.data?.items ?? []).map((v) => ({ store: v.storeName, slug: v.slug, email: v.contactEmail, phone: v.contactPhone, city: v.address?.city, state: v.address?.state, pincode: v.address?.postalCode, gstin: v.gstin, bankOnFile: Boolean(v.bankAccountLast4), commission: v.commissionRate, status: v.status, reason: v.statusReason, applied: v.createdAt, approved: v.approvedAt })))}>Export</Button>
      </PageHero>

      <section className="status-tabs" role="tablist">
        {TABS.map((t) => {
          const n = counts ? (t.key === "all" ? counts.total : counts[t.key]) : undefined;
          return (
            <button key={t.key} type="button" role="tab" aria-selected={status === t.key} className={`status-tab ${status === t.key ? "active" : ""} ${t.key === "pending" && n ? "attention" : ""}`} onClick={() => { setStatus(t.key); setPage(1); setSelected([]); }}>
              <strong>{n ?? "—"}</strong><span>{t.label}</span><small>{t.hint}</small>
            </button>
          );
        })}
      </section>

      <article className="panel directory-panel">
        <div className="table-toolbar">
          <Input prefix={<FiSearch />} placeholder="Search store name or email…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} allowClear />
          <Select value={sort} onChange={(v) => { setSort(v); setPage(1); }} options={SORTS} style={{ minWidth: 180 }} aria-label="Sort" />
          {canManage && selected.length > 0 && <Button type="primary" icon={<FiCheck />} loading={bulkApprove.isPending} onClick={() => Modal.confirm({ title: `Approve ${selected.length} store${selected.length === 1 ? "" : "s"}?`, content: "Each owner is emailed and can then sign in to the Seller Hub to set up their store.", okText: "Approve", onOk: () => bulkApprove.mutateAsync(selected) })}>Approve {selected.length} selected</Button>}
        </div>
        <QueryView query={query} label="vendors">
          <Table rowKey="id" rowClassName="clickable-row" columns={columns} dataSource={query.data?.items} loading={query.isFetching} scroll={{ x: 980 }}
            rowSelection={canManage && status === "pending" ? { selectedRowKeys: selected, onChange: (keys) => setSelected(keys as string[]) } : undefined}
            onRow={(v) => ({ onClick: () => setOpen(v.id) })}
            locale={{ emptyText: status === "pending" ? "No applications waiting — nice work." : "No stores here" }}
            pagination={{ current: page, pageSize: 10, total: query.data?.total, showSizeChanger: false, onChange: setPage }} />
        </QueryView>
      </article>

      <VendorDrawer vendorId={open} onClose={() => setOpen(null)} onDecide={setDecision} />

      <Modal open={Boolean(decision)} title={`${decision?.action === "reject" ? "Reject" : "Suspend"} ${decision?.vendor.storeName || "store"}?`} okText={decision?.action === "reject" ? "Reject application" : "Suspend store"}
        okButtonProps={{ danger: true, loading: decide.isPending, disabled: reason.trim().length < 3 }} onCancel={() => { setDecision(undefined); setReason(""); }} onOk={() => decision && decide.mutate({ id: decision.vendor.id, action: decision.action })}>
        <p className="modal-copy">{decision?.action === "suspend" ? "The store and its products disappear from the shop, it stops receiving orders, and the seller can no longer open the Seller Hub. Its open orders must then be updated or cancelled by an admin from Orders. " : ""}The owner is emailed this reason, and the decision is recorded in the audit log.</p>
        <Space wrap style={{ marginBottom: 10 }}>{decision && REASONS[decision.action].map((r) => <Tag key={r} className="clickable-row" color={reason === r ? "orange" : undefined} onClick={() => setReason(r)}>{r}</Tag>)}</Space>
        <Input.TextArea rows={4} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for this decision" maxLength={500} showCount />
      </Modal>
    </div>
  );
}

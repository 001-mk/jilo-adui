import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Drawer, Empty, Input, InputNumber, Modal, Segmented, Select, Space, Table, Tag, message } from "../../ui";
import { FiCheckCircle, FiEye, FiHelpCircle, FiXCircle } from "react-icons/fi";
import { dateLabel } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { vendorRequestsApi, VR_GROUP_LABELS, VR_STATUS, VR_TYPES, type VendorRequestDecision, type VendorRequestGroup, type VendorRequestRow, type VendorRequestStatus, type VendorRequestType } from "../../api/requests";
import { PageHero, QueryView } from "../../components/ui";
import { useCan } from "../../components/roles";
import { RequestHistory, RequestSummary, StatusTag } from "./RequestParts";

/** What approving each type does, shown before staff confirm. */
const APPROVE_EFFECT: Record<VendorRequestType, string> = {
  profile_change: "The new details are saved on the store right away.",
  tax_rate: "The GST rate is added to the list every seller can choose from.",
  attribute_value: "The value is added to the attribute's list for that category.",
  unit: "Nothing changes automatically: add the unit where it is needed, then approve.",
  category_correction: "The product moves to the new category; commission and the customer price are recalculated.",
  commission_revision: "Enter the rate to apply as this seller's commission rule (leave empty to approve without changing it).",
  early_payout: "Nothing is paid automatically: create the payout in Settlements, then approve.",
  settlement_dispute: "Post any correction in Settlements (adjustment), then approve with a note.",
  suspension_appeal: "The store is reinstated and its listings show again.",
  account_closure: "Listings are archived and the store is closed. Only possible with no open orders, returns or balance.",
  other: "Handle it, then approve with a note to the seller.",
};

export default function SellerRequests() {
  const [params, setParams] = useSearchParams();
  const [group, setGroup] = useState<VendorRequestGroup | "all">((params.get("group") as VendorRequestGroup) || "all");
  const [status, setStatus] = useState(params.get("status") || "open");
  const [search, setSearch] = useState(""); const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const query = { page, limit: 20, ...(group !== "all" ? { group } : {}), ...(status !== "all" ? { status } : {}), ...(search.trim() ? { search: search.trim() } : {}) };
  const list = useQuery({ queryKey: ["vendor-requests", query], queryFn: () => vendorRequestsApi.admin.list(query), placeholderData: (o) => o });
  const close = () => { setOpenId(null); if (params.get("id")) { params.delete("id"); setParams(params, { replace: true }); } };
  return <div className="modern-page">
    <PageHero kicker="Request center" title="Seller requests" description="Business detail changes, GST rates, attribute values, category corrections, commission, early payouts, settlement disputes, suspension appeals and store closures. Approving applies the change where it can; every decision is logged and the seller is told by email." />
    <article className="panel directory-panel">
      <div className="table-toolbar wrap">
        <Segmented value={group} onChange={(v) => { setGroup(v as VendorRequestGroup | "all"); setPage(1); }} options={[{ value: "all", label: "All" }, ...(Object.keys(VR_GROUP_LABELS) as VendorRequestGroup[]).map((g) => ({ value: g, label: VR_GROUP_LABELS[g] }))]} />
        <Select value={status} style={{ minWidth: 170 }} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "open", label: "Open" }, { value: "closed", label: "Decided" }, { value: "all", label: "All" }, ...(Object.keys(VR_STATUS) as VendorRequestStatus[]).map((s) => ({ value: s, label: VR_STATUS[s].label }))]} />
        <Input.Search allowClear placeholder="Subject, number or store" style={{ maxWidth: 260 }} onSearch={(v) => { setSearch(v); setPage(1); }} />
      </div>
      <QueryView query={list} label="requests">
        <Table rowKey="id" rowClassName="clickable-row" onRow={(r) => ({ onClick: () => setOpenId(r.id) })} dataSource={list.data?.items ?? []} loading={list.isFetching} scroll={{ x: 860 }} locale={{ emptyText: <Empty description="No requests here" /> }}
          pagination={{ current: page, pageSize: 20, total: list.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
            { title: "Request", render: (_: unknown, r: VendorRequestRow) => <span><strong>{r.subject}</strong><br /><small className="modal-copy">{r.number}</small></span> },
            { title: "Type", render: (_: unknown, r: VendorRequestRow) => <Tag>{VR_TYPES[r.type].label}</Tag> },
            { title: "Seller", render: (_: unknown, r: VendorRequestRow) => <span>{r.storeName}{r.vendorStatus !== "approved" && <Tag color="red" style={{ marginLeft: 6 }}>{r.vendorStatus}</Tag>}</span> },
            { title: "Sent", render: (_: unknown, r: VendorRequestRow) => dateLabel(r.createdAt) },
            { title: "Status", render: (_: unknown, r: VendorRequestRow) => <StatusTag status={r.status} /> },
            { title: "", render: (_: unknown, r: VendorRequestRow) => <Button size="small" icon={<FiEye />} onClick={(e) => { e.stopPropagation(); setOpenId(r.id); }}>Review</Button> },
          ]} />
      </QueryView>
    </article>
    <Review id={openId} onClose={close} />
  </div>;
}

function Review({ id, onClose }: { id: string | null; onClose: () => void }) {
  const client = useQueryClient(); const canDecide = useCan("requests.manage");
  const q = useQuery({ queryKey: ["vendor-request", id], queryFn: () => vendorRequestsApi.admin.get(id!), enabled: Boolean(id) });
  const r = q.data;
  const [mode, setMode] = useState<VendorRequestDecision["action"] | null>(null);
  const [note, setNote] = useState(""); const [rate, setRate] = useState<number | null>(null);
  useEffect(() => { setMode(null); setNote(""); setRate(null); }, [id]);
  const decide = useMutation({
    mutationFn: (d: VendorRequestDecision) => vendorRequestsApi.admin.decide(id!, d),
    onSuccess: (_, d) => { message.success({ approve: "Approved and applied", reject: "Rejected; the seller was told why", needs_info: "Seller asked for more information", review: "Marked as under review" }[d.action]); setMode(null); setNote(""); ["vendor-request", "vendor-requests", "request-center"].forEach((k) => client.invalidateQueries({ queryKey: [k] })); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const open = r && ["pending", "under_review", "needs_info"].includes(r.status);
  const needsNote = mode === "reject" || mode === "needs_info";
  return <Drawer size={700} open={Boolean(id)} onClose={onClose} title={r ? `${VR_TYPES[r.type].label} · ${r.number}` : "Request"} extra={r && <StatusTag status={r.status} />}>
    {r && <Space orientation="vertical" size="large" style={{ width: "100%" }}>
      <h3 style={{ margin: 0 }}>{r.subject}</h3>
      {r.type === "account_closure" && open && (r.blockers?.length ?? 0) > 0 && <Alert type="warning" showIcon message="This store can't close yet" description={r.blockers!.join(" · ")} />}
      <RequestSummary r={r} documentUrl={(doc) => vendorRequestsApi.admin.documentUrl(r.id, doc)} />
      {r.resolution && <Alert type="success" showIcon message="Result" description={<code className="pre-wrap">{JSON.stringify(r.resolution)}</code>} />}

      {open && canDecide && !mode && <Space wrap>
        <Button type="primary" icon={<FiCheckCircle />} onClick={() => setMode("approve")}>Approve…</Button>
        <Button icon={<FiHelpCircle />} onClick={() => setMode("needs_info")}>Ask for information…</Button>
        <Button danger icon={<FiXCircle />} onClick={() => setMode("reject")}>Reject…</Button>
        {r.status === "pending" && <Button type="text" loading={decide.isPending} onClick={() => decide.mutate({ action: "review" })}>Mark under review</Button>}
      </Space>}
      {mode && <section className="panel" style={{ padding: 16 }}>
        {mode === "approve" && <Alert type="info" showIcon message="What happens" description={APPROVE_EFFECT[r.type]} style={{ marginBottom: 10 }} />}
        {mode === "approve" && r.type === "commission_revision" && <InputNumber addonBefore="New commission %" min={0} max={100} precision={2} value={rate} onChange={(v) => setRate(v)} style={{ marginBottom: 10 }} />}
        <Input.TextArea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)}
          placeholder={mode === "reject" ? "Reason (sent to the seller)" : mode === "needs_info" ? "What do you need from the seller? e.g. Upload the GST certificate" : "Note to the seller (optional)"} />
        <Space style={{ marginTop: 10 }}>
          <Button type="primary" danger={mode === "reject"} loading={decide.isPending} disabled={needsNote && note.trim().length < 5}
            onClick={() => Modal.confirm({ title: "Confirm decision?", content: "The seller is notified by email and in Seller Hub.", onOk: () => decide.mutateAsync({ action: mode, note: note.trim() || undefined, ...(mode === "approve" && rate !== null ? { commissionRate: rate } : {}) }) })}>
            Confirm
          </Button>
          <Button onClick={() => setMode(null)}>Back</Button>
        </Space>
      </section>}
      <RequestHistory r={r} />
    </Space>}
  </Drawer>;
}

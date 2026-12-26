import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Empty, Input, Modal, Popconfirm, Select, Space, Table, Tag, Upload, message } from "../ui";
import { FiCheck, FiEye, FiFileText, FiTrash2, FiUpload, FiX } from "react-icons/fi";
import { dateLabel } from "../api/admin";
import { getAuthError } from "../api/auth";
import { kycApi, type DocStatus, type KycDocument, type KycOverview, type KycStatus } from "../api/operations";

const KYC_COLORS: Record<KycStatus, string> = { not_submitted: "default", pending: "orange", verified: "green", rejected: "red" };
const KYC_LABELS: Record<KycStatus, string> = { not_submitted: "Not submitted", pending: "Waiting for review", verified: "Verified", rejected: "Needs changes" };
const DOC_COLORS: Record<DocStatus, string> = { pending: "orange", verified: "green", rejected: "red" };
export const KycTag = ({ status }: { status: KycStatus }) => <Tag color={KYC_COLORS[status]}>KYC: {KYC_LABELS[status]}</Tag>;
const size = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`);

function Checklist({ k }: { k: KycOverview }) {
  return <Space wrap>{k.required.map((r) => <Tag key={r.type} color={r.verified ? "green" : r.uploaded ? "orange" : "default"} icon={r.verified ? <FiCheck /> : undefined}>{r.label}</Tag>)}</Space>;
}

/** Staff: review a seller's documents (files open in a new tab, streamed through the API, never public). */
export function AdminKycPanel({ vendorId, canReview }: { vendorId: string; canReview: boolean }) {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ["kyc", vendorId], queryFn: () => kycApi.get(vendorId) });
  const [rejecting, setRejecting] = useState<{ doc?: KycDocument } | null>(null); const [note, setNote] = useState("");
  const done = (k: KycOverview) => { client.setQueryData(["kyc", vendorId], k); client.invalidateQueries({ queryKey: ["vendors"] }); };
  const onError = (e: unknown) => message.error(getAuthError(e));
  const decideDoc = useMutation({ mutationFn: (d: { id: string; status: "verified" | "rejected"; note?: string }) => kycApi.decideDocument(vendorId, d.id, { status: d.status, note: d.note }), onSuccess: done, onError });
  const decide = useMutation({ mutationFn: (d: { status: "verified" | "rejected" | "pending"; note?: string }) => kycApi.decide(vendorId, d), onSuccess: (k) => { done(k); message.success(`KYC ${KYC_LABELS[k.kycStatus].toLowerCase()}`); }, onError });
  const k = q.data;
  if (!k) return q.isLoading ? null : <Empty description="Could not load KYC" />;
  const ready = k.required.every((r) => r.verified);
  return <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
    <Space wrap><KycTag status={k.kycStatus} />{k.kycReviewedAt && <small className="modal-copy">Reviewed {dateLabel(k.kycReviewedAt)}</small>}<Tag color={k.hasPan ? "green" : "default"}>PAN on file</Tag><Tag color={k.hasBank ? "green" : "default"}>Bank account on file</Tag><Tag color={k.gstin ? "green" : "default"}>GSTIN {k.gstin ?? "missing"}</Tag></Space>
    {k.kycNote && <Alert type={k.kycStatus === "rejected" ? "warning" : "info"} showIcon message={k.kycNote} />}
    <div><small className="modal-copy">Required:</small> <Checklist k={k} /></div>
    <Table size="small" rowKey="id" pagination={false} dataSource={k.documents} locale={{ emptyText: <Empty description="No documents uploaded yet" /> }} columns={[
      { title: "Document", render: (_: unknown, d: KycDocument) => <span><strong>{d.label}</strong><br /><small className="modal-copy">{d.fileName} · {size(d.size)} · {dateLabel(d.createdAt)}</small></span> },
      { title: "Status", render: (_: unknown, d: KycDocument) => <span><Tag color={DOC_COLORS[d.status]}>{d.status}</Tag>{d.note && <><br /><small className="modal-copy">{d.note}</small></>}</span> },
      { title: "", render: (_: unknown, d: KycDocument) => <Space>
        {canReview && <Button size="small" icon={<FiEye />} href={kycApi.fileUrl(vendorId, d.id)} target="_blank" rel="noreferrer">Open</Button>}
        {canReview && d.status !== "verified" && <Button size="small" icon={<FiCheck />} onClick={() => decideDoc.mutate({ id: d.id, status: "verified" })}>Verify</Button>}
        {canReview && d.status !== "rejected" && <Button size="small" danger icon={<FiX />} onClick={() => { setNote(""); setRejecting({ doc: d }); }}>Reject</Button>}
      </Space> },
    ]} />
    {canReview && <Space wrap>
      <Button type="primary" disabled={!ready || k.kycStatus === "verified"} loading={decide.isPending} onClick={() => decide.mutate({ status: "verified" })}>Mark store as KYC verified</Button>
      <Button danger disabled={k.kycStatus === "rejected"} onClick={() => { setNote(""); setRejecting({}); }}>Ask for changes…</Button>
      {!ready && <small className="modal-copy">Verify PAN, identity and bank proof first.</small>}
    </Space>}
    <Modal open={Boolean(rejecting)} title={rejecting?.doc ? `Reject ${rejecting.doc.label}` : "Ask the seller to fix their KYC"} okText="Send" okButtonProps={{ danger: true, disabled: note.trim().length < 5 }}
      onCancel={() => setRejecting(null)} confirmLoading={decideDoc.isPending || decide.isPending}
      onOk={async () => { if (rejecting?.doc) await decideDoc.mutateAsync({ id: rejecting.doc.id, status: "rejected", note: note.trim() }); else await decide.mutateAsync({ status: "rejected", note: note.trim() }); setRejecting(null); }}>
      <Input.TextArea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. The PAN image is blurred; the name doesn't match the bank account." />
    </Modal>
  </Space>;
}

/** Seller (owner): upload KYC documents and see what the marketplace asked for. */
export function SellerKycPanel() {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ["my-kyc"], queryFn: kycApi.mine });
  const [type, setType] = useState<string>("pan");
  const refresh = () => client.invalidateQueries({ queryKey: ["my-kyc"] });
  const upload = useMutation({ mutationFn: (file: File) => kycApi.upload(type, file), onSuccess: () => { message.success("Uploaded. We'll review it within 2 working days."); refresh(); }, onError: (e) => message.error(getAuthError(e)) });
  const remove = useMutation({ mutationFn: kycApi.remove, onSuccess: refresh, onError: (e) => message.error(getAuthError(e)) });
  const k = q.data;
  if (!k) return null;
  return <Space orientation="vertical" size="middle" style={{ width: "100%" }}>
    <Space wrap><KycTag status={k.kycStatus} /><Checklist k={k} /></Space>
    {k.kycStatus === "rejected" && k.kycNote && <Alert type="warning" showIcon message="Please fix and re-upload" description={k.kycNote} />}
    {k.kycStatus !== "verified" && <Alert type="info" showIcon message="Why we need this" description="Indian marketplace rules (GST TCS and income-tax TDS) and Razorpay require us to verify every seller. Upload a clear PDF or photo (max 8 MB). Files are stored privately and only our verification team can open them." />}
    <Space wrap>
      <Select style={{ minWidth: 300 }} value={type} onChange={setType} options={k.types.map((t) => ({ value: t.type, label: `${t.label}${t.required ? " (required)" : ""}` }))} />
      <Upload accept="application/pdf,image/jpeg,image/png,image/webp" showUploadList={false} beforeUpload={(file) => { if (file.size > 8 * 1024 * 1024) { message.error("The file must be at most 8 MB"); return Upload.LIST_IGNORE; } upload.mutate(file); return false; }}>
        <Button type="primary" icon={<FiUpload />} loading={upload.isPending}>Upload document</Button>
      </Upload>
    </Space>
    <Table size="small" rowKey="id" pagination={false} dataSource={k.documents} locale={{ emptyText: <Empty description="Nothing uploaded yet" /> }} columns={[
      { title: "Document", render: (_: unknown, d: KycDocument) => <span><FiFileText /> <strong>{d.label}</strong><br /><small className="modal-copy">{d.fileName} · {dateLabel(d.createdAt)}</small></span> },
      { title: "Status", render: (_: unknown, d: KycDocument) => <span><Tag color={DOC_COLORS[d.status]}>{d.status === "pending" ? "in review" : d.status}</Tag>{d.note && <><br /><small className="modal-copy">{d.note}</small></>}</span> },
      { title: "", render: (_: unknown, d: KycDocument) => <Space>
        <Button size="small" icon={<FiEye />} href={kycApi.myFileUrl(d.id)} target="_blank" rel="noreferrer" />
        {d.status !== "verified" && <Popconfirm title="Remove this document?" onConfirm={() => remove.mutate(d.id)}><Button size="small" danger icon={<FiTrash2 />} /></Popconfirm>}
      </Space> },
    ]} />
  </Space>;
}

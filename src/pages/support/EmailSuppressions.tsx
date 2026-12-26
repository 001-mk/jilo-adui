import { useDeferredValue, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Empty, Form, Input, Modal, Popconfirm, Segmented, Table, Tag, message } from "../../ui";
import { FiAlertTriangle, FiMail, FiPlus, FiSearch, FiShield, FiTrash2 } from "react-icons/fi";
import { dateLabel, opsApi, type Suppression } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { PageHero, QueryView } from "../../components/ui";
import { useCan } from "../../components/roles";

const REASON_COLORS: Record<string, string> = { bounced: "red", complained: "volcano", manual: "default" };

/** Addresses the platform never emails (hard bounces, spam complaints, or blocked by staff). */
export default function EmailSuppressions() {
  const client = useQueryClient(); const canManage = useCan("email.manage"); const [form] = Form.useForm();
  const [search, setSearch] = useState(""); const term = useDeferredValue(search); const [page, setPage] = useState(1); const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<"all" | "bounced" | "complained" | "manual">("all");
  const params = { page, limit: 15, ...(term ? { search: term } : {}) };
  const query = useQuery({ queryKey: ["suppressions", params], queryFn: () => opsApi.suppressions(params), placeholderData: (old) => old });
  const items = query.data?.items ?? []; const shown = reason === "all" ? items : items.filter((item) => item.reason === reason);
  const refresh = () => client.invalidateQueries({ queryKey: ["suppressions"] });
  const add = useMutation({ mutationFn: (v: { email: string; detail?: string }) => opsApi.suppress(v.email.trim(), v.detail?.trim() || undefined), onSuccess: () => { message.success("Address blocked"); setOpen(false); form.resetFields(); refresh(); }, onError: (e) => message.error(getAuthError(e)) });
  const remove = useMutation({ mutationFn: opsApi.unsuppress, onSuccess: () => { message.success("Address can receive email again"); refresh(); }, onError: (e) => message.error(getAuthError(e)) });
  const columns = [
    { title: "Email", dataIndex: "email", render: (v: string) => <strong>{v}</strong> },
    { title: "Reason", dataIndex: "reason", render: (v: string) => <Tag color={REASON_COLORS[v]}>{v}</Tag> },
    { title: "Detail", dataIndex: "detail", render: (v: string | null) => v || "—" },
    { title: "Since", dataIndex: "createdAt", render: (v: string) => dateLabel(v, true) },
    ...(canManage ? [{ title: "", width: 60, render: (_: unknown, s: Suppression) => <Popconfirm title="Allow email to this address again?" description={s.reason === "complained" ? "They marked our mail as spam; only do this if they asked." : undefined} onConfirm={() => remove.mutate(s.email)}><Button size="small" icon={<FiTrash2 />} aria-label="Remove" /></Popconfirm> }] : []),
  ];
  return (
    <div className="modern-page operations-page suppression-page">
      <PageHero kicker="Deliverability" title="Email suppressions" description="Addresses we never email: hard bounces and spam complaints are added automatically, and you can block an address by hand.">
        {canManage && <Button type="primary" icon={<FiPlus />} onClick={() => setOpen(true)}>Block address</Button>}
      </PageHero>
      <section className="catalog-summary-grid"><article><span><FiShield /></span><div><small>Total blocked</small><strong>{query.data?.total ?? 0}</strong><em>Protected from further sends</em></div></article><article><span><FiMail /></span><div><small>Hard bounces</small><strong>{items.filter((i) => i.reason === "bounced").length}</strong><em>On this page</em></div></article><article className={items.some((i) => i.reason === "complained") ? "attention" : ""}><span><FiAlertTriangle /></span><div><small>Complaints</small><strong>{items.filter((i) => i.reason === "complained").length}</strong><em>Restore only with consent</em></div></article><article><span><FiPlus /></span><div><small>Manual blocks</small><strong>{items.filter((i) => i.reason === "manual").length}</strong><em>Added by the team</em></div></article></section>
      <article className="panel directory-panel catalog-directory">
        <div className="table-toolbar wrap"><Input prefix={<FiSearch />} placeholder="Search email…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} allowClear /><Segmented value={reason} onChange={(value) => setReason(value as typeof reason)} options={[{ value: "all", label: "All" }, { value: "bounced", label: "Bounces" }, { value: "complained", label: "Complaints" }, { value: "manual", label: "Manual" }]} /></div>
        <QueryView query={query} label="suppressions"><Table rowKey="id" columns={columns} dataSource={shown} loading={query.isFetching} scroll={{ x: 700 }} locale={{ emptyText: <Empty description="No suppressed addresses match this view" /> }} pagination={{ current: page, pageSize: 15, total: query.data?.total, showSizeChanger: false, onChange: setPage, showTotal: (total) => `${total} suppressed addresses` }} /></QueryView>
      </article>
      <Modal open={open} title="Block an email address" okText="Block" confirmLoading={add.isPending} onCancel={() => setOpen(false)} onOk={() => form.submit()} forceRender>
        <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => add.mutate(v)}>
          <Form.Item name="email" label="Email" rules={[{ required: true, type: "email" }]}><Input /></Form.Item>
          <Form.Item name="detail" label="Why (optional)"><Input maxLength={300} placeholder="e.g. Customer asked to stop all email" /></Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

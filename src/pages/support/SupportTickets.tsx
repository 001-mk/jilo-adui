import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Checkbox, Descriptions, Drawer, Empty, Form, Input, Modal, Popconfirm, Segmented, Select, Space, Switch, Table, Tag, message } from "../../ui";
import { FiLock, FiPlus, FiSend, FiUnlock, FiUserCheck } from "react-icons/fi";
import { dateLabel, vendorApi } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { PRIORITY_COLORS, supportApi, TICKET_CATEGORY_LABELS, TICKET_STATUS, type TicketCategory, type TicketDetail, type TicketPriority, type TicketRow, type TicketStatus } from "../../api/requests";
import { PageHero, QueryView } from "../../components/ui";
import type { RootState } from "../../types/auth";

const WHO = { customer: "Customer", seller: "Seller", staff: "Marketplace" } as const;
/** The last message came from the other side and the ticket is still being worked on. */
const yourTurn = (t: Pick<TicketRow, "status" | "lastAuthor" | "locked">, staff: boolean) =>
  !t.locked && !["resolved", "closed"].includes(t.status) && Boolean(t.lastAuthor) && t.lastAuthor !== (staff ? "staff" : "seller");

/** Support tickets. Staff: the queue for every ticket. Sellers: their customers' tickets and their own to the marketplace. */
export default function SupportTickets() {
  const role = useSelector((s: RootState) => s.auth_slice.value.role);
  const staff = role !== "vendor";
  const api = staff ? supportApi.admin : supportApi.vendor;
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState(params.get("status") || "active");
  const [assigned, setAssigned] = useState(params.get("assigned") || "");
  const [priority, setPriority] = useState(params.get("priority") || "");
  const [from, setFrom] = useState(params.get("from") || "");
  const [search, setSearch] = useState(""); const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const [creating, setCreating] = useState(false);
  const query = { page, limit: 20, ...(status !== "all" ? { status } : {}), ...(assigned ? { assigned } : {}), ...(priority ? { priority } : {}), ...(from ? { from } : {}), ...(search.trim() ? { search: search.trim() } : {}) };
  const list = useQuery({ queryKey: ["tickets", staff, query], queryFn: () => api.list(query), placeholderData: (o) => o, refetchInterval: 60_000 });
  const close = () => { setOpenId(null); if (params.get("id")) { params.delete("id"); setParams(params, { replace: true }); } };
  return <div className="modern-page">
    <PageHero kicker={staff ? "Request center" : "Seller Hub"} title="Support tickets"
      description={staff ? "Customer and seller tickets in one queue. Reply, assign, set priority, bring the seller in, write internal notes, and lock a thread if someone is abusive. Contact details are never shared: everyone talks here." : "Customers who need help with one of your packages, and your own tickets to the marketplace. Reply here: customer contact details are not shared."}>
      {!staff && <Button type="primary" icon={<FiPlus />} onClick={() => setCreating(true)}>Contact the marketplace</Button>}
    </PageHero>
    <article className="panel directory-panel">
      <div className="table-toolbar wrap">
        <Segmented value={status} onChange={(v) => { setStatus(String(v)); setPage(1); }} options={[{ value: "active", label: "Active" }, { value: "open", label: "Open" }, { value: "waiting", label: "Waiting" }, { value: "resolved", label: "Resolved" }, { value: "closed", label: "Closed" }, { value: "all", label: "All" }]} />
        {!staff && <Segmented value={from} onChange={(v) => { setFrom(String(v)); setPage(1); }} options={[{ value: "", label: "All" }, { value: "customer", label: "From customers" }, { value: "vendor", label: "Mine to the marketplace" }]} />}
        {staff && <>
          <Select value={assigned} style={{ minWidth: 150 }} onChange={(v) => { setAssigned(v); setPage(1); }} options={[{ value: "", label: "Anyone" }, { value: "me", label: "Assigned to me" }, { value: "none", label: "Unassigned" }]} />
          <Select value={priority} style={{ minWidth: 130 }} onChange={(v) => { setPriority(v); setPage(1); }} options={[{ value: "", label: "Any priority" }, ...(["urgent", "high", "normal", "low"] as TicketPriority[]).map((p) => ({ value: p, label: p }))]} />
          <Select value={from} style={{ minWidth: 130 }} onChange={(v) => { setFrom(v); setPage(1); }} options={[{ value: "", label: "From anyone" }, { value: "customer", label: "Customers" }, { value: "vendor", label: "Sellers" }]} />
        </>}
        <Input.Search allowClear placeholder="Subject, ticket or order number" style={{ maxWidth: 260 }} onSearch={(v) => { setSearch(v); setPage(1); }} />
      </div>
      <QueryView query={list} label="tickets">
        <Table rowKey="id" rowClassName="clickable-row" onRow={(r) => ({ onClick: () => setOpenId(r.id) })} dataSource={list.data?.items ?? []} loading={list.isFetching} scroll={{ x: 880 }} locale={{ emptyText: <Empty description="No tickets" /> }}
          pagination={{ current: page, pageSize: 20, total: list.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
            { title: "Ticket", render: (_: unknown, t: TicketRow) => <span><strong>{t.subject}</strong>{t.locked && <FiLock style={{ marginLeft: 6 }} />}<br /><small className="modal-copy">{t.number} · {TICKET_CATEGORY_LABELS[t.category]}{t.orderNumber ? ` · ${t.orderNumber}` : ""}</small></span> },
            { title: "From", render: (_: unknown, t: TicketRow) => <span>{t.requesterRole === "vendor" ? <Tag color="purple">Seller</Tag> : <Tag>Customer</Tag>}{staff && t.storeName && <small className="modal-copy">{t.storeName}</small>}</span> },
            ...(staff ? [
              { title: "Priority", render: (_: unknown, t: TicketRow) => <Tag color={PRIORITY_COLORS[t.priority]}>{t.priority}</Tag> },
              { title: "Assigned", render: (_: unknown, t: TicketRow) => t.assignedTo ?? <small className="modal-copy">—</small> },
            ] : []),
            { title: "Last message", render: (_: unknown, t: TicketRow) => <span>{dateLabel(t.lastMessageAt, true)}{t.lastAuthor && <><br /><small className="modal-copy">by {WHO[t.lastAuthor]}</small></>}</span> },
            { title: "Status", render: (_: unknown, t: TicketRow) => <span><Tag color={TICKET_STATUS[t.status].color}>{TICKET_STATUS[t.status].label}</Tag>{yourTurn(t, staff) && <><br /><Tag color="volcano" style={{ marginTop: 4 }}>Your turn</Tag></>}</span> },
          ]} />
      </QueryView>
    </article>
    <Ticket id={openId} staff={staff} onClose={close} />
    {!staff && <NewTicket open={creating} onClose={() => setCreating(false)} onCreated={(id) => { list.refetch(); setOpenId(id); }} />}
  </div>;
}

function Ticket({ id, staff, onClose }: { id: string | null; staff: boolean; onClose: () => void }) {
  const client = useQueryClient(); const me = useSelector((s: RootState) => s.auth_slice.value);
  const api = staff ? supportApi.admin : supportApi.vendor;
  const q = useQuery({ queryKey: ["ticket", staff, id], queryFn: () => api.get(id!), enabled: Boolean(id), refetchInterval: 30_000 });
  const t = q.data;
  const [body, setBody] = useState(""); const [internal, setInternal] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  // Open on the newest message, and follow new ones.
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [t?.messages.length, id]);
  useEffect(() => { setBody(""); setInternal(false); }, [id]);
  const refresh = (d?: TicketDetail) => { if (d) client.setQueryData(["ticket", staff, id], d); client.invalidateQueries({ queryKey: ["tickets"] }); client.invalidateQueries({ queryKey: ["request-center"] }); };
  const onError = (e: unknown) => message.error(getAuthError(e));
  const reply = useMutation({ mutationFn: () => api.reply(id!, body.trim(), staff && internal), onSuccess: (d) => { setBody(""); refresh(d); }, onError });
  const update = useMutation({ mutationFn: (d: Parameters<typeof supportApi.admin.update>[1]) => supportApi.admin.update(id!, d), onSuccess: (d) => { message.success("Saved"); refresh(d); }, onError });
  const closeT = useMutation({ mutationFn: () => supportApi.vendor.close(id!), onSuccess: (d) => refresh(d), onError });
  const canWrite = t && (staff || (!t.locked && t.status !== "closed"));
  const myId = me._id;
  return <Drawer size={720} open={Boolean(id)} onClose={onClose} title={t ? `${t.number} · ${t.subject}` : "Ticket"} extra={t && <Tag color={TICKET_STATUS[t.status].color}>{TICKET_STATUS[t.status].label}</Tag>}>
    {t && <Space orientation="vertical" size="large" style={{ width: "100%" }}>
      <Descriptions size="small" column={2} bordered items={[
        { label: "Category", children: TICKET_CATEGORY_LABELS[t.category] },
        { label: "Opened", children: dateLabel(t.createdAt, true) },
        ...(t.orderNumber ? [{ label: "Order", children: <span>{t.orderNumber}{t.vendorOrderNumber && <small className="modal-copy"> · package {t.vendorOrderNumber}</small>}</span> }] : []),
        ...(t.storeName ? [{ label: "Seller", children: t.storeName }] : []),
        ...(staff && t.customerEmail ? [{ label: "Customer", children: `${t.customerName ?? ""} · ${t.customerEmail}` }] : []),
        ...(staff ? [{ label: "Assigned", children: t.assignedTo ?? "—" }] : []),
      ]} />
      {staff && <Space wrap>
        <Select value={t.status} style={{ width: 170 }} onChange={(v: TicketStatus) => update.mutate({ status: v })} options={(Object.keys(TICKET_STATUS) as TicketStatus[]).map((s) => ({ value: s, label: TICKET_STATUS[s].label }))} />
        <Select value={t.priority} style={{ width: 120 }} onChange={(v: TicketPriority) => update.mutate({ priority: v })} options={(["low", "normal", "high", "urgent"] as TicketPriority[]).map((p) => ({ value: p, label: p }))} />
        {t.assignedToId !== myId && myId && <Button icon={<FiUserCheck />} onClick={() => update.mutate({ assignedToId: myId })}>Assign to me</Button>}
        {t.assignedToId && <Button type="text" onClick={() => update.mutate({ assignedToId: null })}>Unassign</Button>}
        {t.storeName && t.requesterRole === "customer" && <Space size={4}><Switch size="small" checked={t.sellerCanReply} onChange={(v) => update.mutate({ sellerCanReply: v })} /><span>Seller can reply</span></Space>}
        <Popconfirm title={t.locked ? "Let the customer and seller write again?" : "Lock this thread? The customer and seller can't write until you unlock it."} onConfirm={() => update.mutate({ locked: !t.locked })}>
          <Button danger={!t.locked} icon={t.locked ? <FiUnlock /> : <FiLock />}>{t.locked ? "Unlock" : "Lock"}</Button>
        </Popconfirm>
      </Space>}
      {!staff && t.requesterRole === "customer" && <Alert type="info" showIcon message="A customer asked about one of your packages" description="Reply here: the marketplace team can read the thread. The customer's email and phone are not shared." />}
      {t.locked && <Alert type="warning" showIcon message="Thread locked" description={staff ? "Only staff can write." : "The marketplace has closed this conversation for replies."} />}
      <div className="ticket-thread">
        {t.messages.map((m) => {
          const mine = staff ? m.authorRole === "staff" && !m.internal : m.authorRole === "seller";
          return <div key={m.id} className={`ticket-msg ${mine ? "mine" : ""} ${m.internal ? "internal" : ""}`}>
            <small>{m.internal ? "Internal note · " : ""}{WHO[m.authorRole]}{staff && m.authorEmail ? ` (${m.authorEmail})` : ""} · {dateLabel(m.createdAt, true)}</small>{m.body}
          </div>;
        })}
        <div ref={end} />
      </div>
      {!canWrite && t.status === "closed" && !t.locked && <Alert type="info" showIcon message="This ticket is closed" description={staff ? "Change the status to reopen it." : "Need more help? Open a new ticket."} />}
      {canWrite && <Space orientation="vertical" style={{ width: "100%" }}>
        <Input.TextArea rows={4} maxLength={4000} showCount value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && body.trim() && !reply.isPending) reply.mutate(); }} placeholder={internal ? "Internal note: only staff see this (Ctrl+Enter to add)" : "Write a reply (Ctrl+Enter to send)"} />
        <Space>
          <Button type="primary" icon={<FiSend />} disabled={!body.trim()} loading={reply.isPending} onClick={() => reply.mutate()}>{internal ? "Add note" : "Send reply"}</Button>
          {staff && <Checkbox checked={internal} onChange={(e) => setInternal(e.target.checked)}>Internal note</Checkbox>}
          {!staff && t.requesterRole === "vendor" && t.status !== "closed" && <Popconfirm title="Close this ticket?" onConfirm={() => closeT.mutate()}><Button>Close ticket</Button></Popconfirm>}
        </Space>
      </Space>}
    </Space>}
  </Drawer>;
}

const ORDER_TOPICS: TicketCategory[] = ["order", "payout", "payment", "return", "complaint"];

function NewTicket({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [form] = Form.useForm<{ category: TicketCategory; subject: string; message: string; vendorOrderId?: string }>();
  const category = Form.useWatch("category", form) as TicketCategory | undefined;
  const [orderSearch, setOrderSearch] = useState("");
  const showOrder = Boolean(category && ORDER_TOPICS.includes(category));
  const orders = useQuery({ queryKey: ["ticket-order-picker", orderSearch], queryFn: () => vendorApi.orders.list({ page: 1, limit: 20, ...(orderSearch ? { search: orderSearch } : {}) }), enabled: open && showOrder, placeholderData: (o) => o });
  const create = useMutation({ mutationFn: (v: { category: TicketCategory; subject: string; message: string; vendorOrderId?: string }) => supportApi.vendor.create({ ...v, subject: v.subject.trim(), message: v.message.trim(), vendorOrderId: showOrder ? v.vendorOrderId || undefined : undefined }),
    onSuccess: (t) => { message.success(`Ticket ${t.number} opened. You'll get an email when the marketplace replies.`); form.resetFields(); onClose(); onCreated(t.id); }, onError: (e) => message.error(getAuthError(e)) });
  return <Modal open={open} title="Contact the marketplace" okText="Open ticket" confirmLoading={create.isPending} onCancel={onClose} onOk={() => form.submit()} destroyOnHidden width={600}>
    <p className="modal-copy">For a change to your store, a GST rate, a category or a payout decision, use <b>Requests</b> instead: those are applied automatically when approved.</p>
    <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => create.mutate(v)} initialValues={{ category: "technical" }}>
      <Form.Item name="category" label="Topic"><Select options={(["technical", "order", "payout", "payment", "return", "product", "account", "complaint", "other"] as TicketCategory[]).map((c) => ({ value: c, label: TICKET_CATEGORY_LABELS[c] }))} /></Form.Item>
      {showOrder && <Form.Item name="vendorOrderId" label="About an order (optional)" extra="Linking the order saves the team from asking which one.">
        <Select allowClear showSearch filterOption={false} onSearch={setOrderSearch} loading={orders.isFetching} placeholder="Search your order number"
          options={(orders.data?.items ?? []).map((o) => ({ value: o.id, label: `${o.vendorOrderNumber} · ${o.orderNumber} · ${dateLabel(o.createdAt)}` }))} />
      </Form.Item>}
      <Form.Item name="subject" label="Subject" rules={[{ required: true, whitespace: true, min: 3, max: 160 }]}><Input maxLength={160} placeholder="One line about the problem" /></Form.Item>
      <Form.Item name="message" label="Message" rules={[{ required: true, whitespace: true, min: 5, max: 4000 }]}><Input.TextArea rows={6} maxLength={4000} showCount placeholder="What happened, what you expected, and anything you already tried." /></Form.Item>
    </Form>
  </Modal>;
}

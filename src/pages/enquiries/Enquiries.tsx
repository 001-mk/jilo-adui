import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Avatar, Button, Drawer, Empty, Input, Segmented, Select, Space, Table, Tag, message } from "../../ui";
import { FiCheckCircle, FiClock, FiInbox, FiMail, FiMessageSquare, FiPhone, FiSearch } from "react-icons/fi";
import { adminApi, dateLabel, titleCase, type Enquiry, type EnquiryStatus } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { PageHero, QueryView } from "../../components/ui";

const STATUSES: EnquiryStatus[] = ["new", "in_progress", "closed"];
const replyLink = (item: Enquiry) => "mailto:" + item.email + "?subject=" + encodeURIComponent("Re: " + (item.subject || "Your enquiry"));

export default function Enquiries() {
  const client = useQueryClient(); const [status, setStatus] = useState<EnquiryStatus | "all">("new"); const [page, setPage] = useState(1);
  const [search, setSearch] = useState(""); const [selected, setSelected] = useState<Enquiry | null>(null);
  const params = { page, limit: 10, ...(status !== "all" ? { status } : {}) };
  const query = useQuery({ queryKey: ["enquiries", params], queryFn: () => adminApi.enquiries.list(params), placeholderData: (old) => old });
  const items = query.data?.items ?? [];
  const shown = useMemo(() => { const term = search.trim().toLowerCase(); return term ? items.filter((item) => [item.name, item.email, item.phone, item.subject, item.message].join(" ").toLowerCase().includes(term)) : items; }, [items, search]);
  const counts = { new: items.filter((item) => item.status === "new").length, active: items.filter((item) => item.status === "in_progress").length, closed: items.filter((item) => item.status === "closed").length };
  const update = useMutation({ mutationFn: ({ id, to }: { id: string; to: EnquiryStatus }) => adminApi.enquiries.setStatus(id, to), onSuccess: (item) => { message.success("Enquiry marked " + titleCase(item.status)); setSelected((current) => current?.id === item.id ? item : current); client.invalidateQueries({ queryKey: ["enquiries"] }); client.invalidateQueries({ queryKey: ["enquiry-count"] }); }, onError: (error) => message.error(getAuthError(error)) });
  const columns = [
    { title: "Customer", width: 220, render: (_: unknown, item: Enquiry) => <div className="person-cell"><Avatar>{item.name[0]?.toUpperCase()}</Avatar><span><strong>{item.name}</strong><small>{item.email}{item.phone ? " · " + item.phone : ""}</small></span></div> },
    { title: "Message", render: (_: unknown, item: Enquiry) => <div className="comment-summary"><strong>{item.subject || "No subject"}</strong><span>{item.message}</span></div> },
    { title: "Received", width: 150, render: (_: unknown, item: Enquiry) => dateLabel(item.createdAt, true) },
    { title: "Status", width: 155, render: (_: unknown, item: Enquiry) => <span onClick={(event) => event.stopPropagation()}><Select size="small" value={item.status} loading={update.isPending && update.variables?.id === item.id} style={{ width: 140 }} onChange={(to) => update.mutate({ id: item.id, to })} options={STATUSES.map((value) => ({ value, label: titleCase(value) }))} /></span> },
    { title: "Actions", width: 115, render: (_: unknown, item: Enquiry) => <Space onClick={(event) => event.stopPropagation()}><Button size="small" onClick={() => setSelected(item)}>Open</Button><Button size="small" icon={<FiMail />} href={replyLink(item)} aria-label="Reply by email" /></Space> },
  ];
  return <div className="modern-page operations-page enquiry-page">
    <PageHero kicker="Customer care" title="Customer enquiries" description="Read every storefront message, reply through the right channel, and keep ownership clear until resolution."><div className="page-stat"><strong>{query.data?.total ?? 0}</strong><span>{status === "all" ? "Enquiries found" : titleCase(status)}</span></div></PageHero>
    <section className="catalog-summary-grid"><article className={counts.new ? "attention" : ""}><span><FiInbox /></span><div><small>New</small><strong>{counts.new}</strong><em>On this page</em></div></article><article><span><FiClock /></span><div><small>In progress</small><strong>{counts.active}</strong><em>Being handled</em></div></article><article><span><FiCheckCircle /></span><div><small>Resolved</small><strong>{counts.closed}</strong><em>Closed conversations</em></div></article><article><span><FiMessageSquare /></span><div><small>Current view</small><strong>{items.length}</strong><em>Of {query.data?.total ?? 0} results</em></div></article></section>
    <article className="panel directory-panel catalog-directory"><div className="table-toolbar wrap"><Input prefix={<FiSearch />} placeholder="Search this page…" value={search} onChange={(event) => setSearch(event.target.value)} allowClear /><Segmented value={status} onChange={(value) => { setStatus(value as EnquiryStatus | "all"); setPage(1); }} options={[...STATUSES.map((value) => ({ value, label: titleCase(value) })), { value: "all", label: "All" }]} /></div><QueryView query={query} label="enquiries"><Table rowKey="id" rowClassName="clickable-row" onRow={(item) => ({ onClick: () => setSelected(item) })} columns={columns} dataSource={shown} loading={query.isFetching} scroll={{ x: 950 }} locale={{ emptyText: <Empty description="No enquiries match this view" /> }} pagination={{ current: page, pageSize: 10, total: query.data?.total, showSizeChanger: false, onChange: setPage, showTotal: (total) => total + " enquiries" }} /></QueryView></article>
    <Drawer title="Enquiry details" size={560} open={Boolean(selected)} onClose={() => setSelected(null)} extra={selected && <Tag color={selected.status === "new" ? "orange" : selected.status === "closed" ? "green" : "blue"}>{titleCase(selected.status)}</Tag>}>
      {selected && <div className="review-detail"><div className="review-detail-head"><Avatar size={48}>{selected.name[0]?.toUpperCase()}</Avatar><div><strong>{selected.name}</strong><small>Received {dateLabel(selected.createdAt, true)}</small></div></div><section><small>SUBJECT</small><h3>{selected.subject || "No subject"}</h3></section><section><small>MESSAGE</small><p className="pre-wrap">{selected.message}</p></section><section className="contact-panel"><small>CONTACT</small><p><FiMail /> <a href={"mailto:" + selected.email}>{selected.email}</a></p>{selected.phone && <p><FiPhone /> <a href={"tel:" + selected.phone}>{selected.phone}</a></p>}</section><Space wrap><Button type="primary" icon={<FiMail />} href={replyLink(selected)}>Reply by email</Button><Select value={selected.status} loading={update.isPending} onChange={(to) => update.mutate({ id: selected.id, to })} options={STATUSES.map((value) => ({ value, label: titleCase(value) }))} /></Space></div>}
    </Drawer>
  </div>;
}

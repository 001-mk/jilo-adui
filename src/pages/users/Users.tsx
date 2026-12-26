import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Avatar, Button, Input, Select, Switch, Table, Tag, Tooltip } from "../../ui";
import { FiAward, FiDownload, FiRepeat, FiSearch, FiShoppingCart, FiUser, FiUserPlus } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { adminApi, dateLabel, exportCsv, money, type Customer } from "../../api/admin";
import { fullName, useCustomerStatus } from "./customers";
import { PageHero, QueryView, StatusTag } from "../../components/ui";
import { useCan } from "../../components/roles";

type TabKey = "all" | "active" | "unverified" | "suspended" | "deleted";
const TABS: { key: TabKey; label: string; hint: string }[] = [
  { key: "all", label: "All customers", hint: "Every shopper account" },
  { key: "active", label: "Active", hint: "Can sign in and order" },
  { key: "unverified", label: "Email not confirmed", hint: "Haven't clicked the link" },
  { key: "suspended", label: "Suspended", hint: "Blocked from signing in" },
  { key: "deleted", label: "Deleted", hint: "Closed by the customer" },
];
const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "—");

export default function Users() {
  const navigate = useNavigate(); const canManage = useCan("customers.manage"); const status = useCustomerStatus();
  const [search, setSearch] = useState(""); const term = useDeferredValue(search);
  const [tab, setTab] = useState<TabKey>("all"); const [sort, setSort] = useState("newest"); const [page, setPage] = useState(1);
  const stats = useQuery({ queryKey: ["customer-stats"], queryFn: adminApi.customers.stats });
  const filter = tab === "unverified" ? { verified: "false", status: "active" } : tab !== "all" ? { status: tab } : {};
  const params = { page, limit: 15, sort, ...filter, ...(term ? { search: term } : {}) };
  const query = useQuery({ queryKey: ["customers", params], queryFn: () => adminApi.customers.list(params), placeholderData: (old) => old });
  const s = stats.data;
  const counts: Record<TabKey, number | undefined> = { all: s?.total, active: s?.active, unverified: s?.unverified, suspended: s?.suspended, deleted: s?.deleted };

  const columns = [
    { title: "Customer", render: (_: unknown, u: Customer) => <div className="person-cell"><Avatar src={u.avatarUrl} icon={<FiUser />} /><span><strong>{fullName(u)}</strong><small>{u.email}{u.phone ? ` · ${u.phone}` : ""}</small></span></div> },
    { title: "Orders", width: 90, render: (_: unknown, u: Customer) => (u.orders ? <strong>{u.orders}</strong> : <span className="modal-copy">0</span>) },
    { title: "Spent", width: 120, align: "right" as const, render: (_: unknown, u: Customer) => (u.spent ? money(u.spent) : "—") },
    { title: "Last order", width: 130, render: (_: unknown, u: Customer) => (u.lastOrderAt ? dateLabel(u.lastOrderAt) : <span className="modal-copy">Never</span>) },
    { title: "Joined", width: 120, render: (_: unknown, u: Customer) => dateLabel(u.createdAt) },
    { title: "Last sign-in", width: 130, render: (_: unknown, u: Customer) => (u.lastLoginAt ? dateLabel(u.lastLoginAt) : "Never") },
    { title: "Email", width: 110, render: (_: unknown, u: Customer) => (u.emailVerifiedAt ? <Tag color="green">Confirmed</Tag> : <Tooltip title="They haven't clicked the confirmation link"><Tag color="orange">Unconfirmed</Tag></Tooltip>) },
    { title: "Status", width: 110, render: (_: unknown, u: Customer) => <StatusTag value={u.status} /> },
    { title: "Access", width: 80, render: (_: unknown, u: Customer) => <span onClick={(e) => e.stopPropagation()}><Switch checked={u.status === "active"} disabled={!canManage || u.status === "deleted"} loading={status.isPending} onChange={(on) => status.toggle(u, on)} /></span> },
  ];

  return (
    <div className="modern-page">
      <PageHero kicker="People" title="Customers" description="Find shoppers, see what they buy, and suspend accounts that abuse the marketplace.">
        <Button icon={<FiDownload />} onClick={() => exportCsv("customers.csv", (query.data?.items ?? []).map((u) => ({ name: fullName(u), email: u.email, phone: u.phone, orders: u.orders ?? 0, spent: (u.spent ?? 0) / 100, lastOrder: u.lastOrderAt, joined: u.createdAt, lastSignIn: u.lastLoginAt, emailConfirmed: Boolean(u.emailVerifiedAt), status: u.status })))}>Export</Button>
      </PageHero>

      <section className="kpi-row">
        <article className="kpi"><FiUserPlus /><span><small>New customers</small><strong>{s ? s.new7Days : "—"} this week</strong><em>{s ? `${s.new30Days} in the last 30 days` : ""}</em></span></article>
        <article className="kpi"><FiShoppingCart /><span><small>Have ordered</small><strong>{s ? pct(s.buyers, s.total) : "—"}</strong><em>{s ? `${s.buyers} of ${s.total} customers` : ""}</em></span></article>
        <article className="kpi"><FiRepeat /><span><small>Repeat buyers</small><strong>{s ? pct(s.repeatBuyers, s.buyers) : "—"}</strong><em>{s ? `${s.repeatBuyers} ordered more than once` : ""}</em></span></article>
        <article className="kpi"><FiAward /><span><small>Average lifetime spend</small><strong>{s ? money(s.averageLifetimeSpend) : "—"}</strong><em>Per customer who has ordered</em></span></article>
      </section>

      <section className="status-tabs" role="tablist">
        {TABS.map((t) => <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`status-tab ${tab === t.key ? "active" : ""}`} onClick={() => { setTab(t.key); setPage(1); }}><strong>{counts[t.key] ?? "—"}</strong><span>{t.label}</span><small>{t.hint}</small></button>)}
      </section>

      <article className="panel directory-panel">
        <div className="table-toolbar">
          <Input prefix={<FiSearch />} placeholder="Search name or email…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} allowClear />
          <Select value={sort} onChange={(v) => { setSort(v); setPage(1); }} style={{ minWidth: 180 }} options={[{ value: "newest", label: "Newest first" }, { value: "oldest", label: "Oldest first" }, { value: "name", label: "Name A–Z" }, { value: "last_login", label: "Recently signed in" }]} />
        </div>
        <QueryView query={query} label="customers">
          <Table rowKey="id" rowClassName="clickable-row" columns={columns} dataSource={query.data?.items} loading={query.isFetching} scroll={{ x: 1020 }} onRow={(u) => ({ onClick: () => navigate(`/users/${u.id}`) })}
            pagination={{ current: page, pageSize: 15, total: query.data?.total, showSizeChanger: false, onChange: setPage, showTotal: (t) => `${t} customers` }} />
        </QueryView>
      </article>
    </div>
  );
}

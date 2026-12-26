import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Descriptions, Drawer, Empty, Input, Table, Tag } from "../../ui";
import { FiActivity, FiDownload, FiGlobe, FiSearch, FiShield, FiUser } from "react-icons/fi";
import { dateLabel, exportCsv, opsApi, titleCase, type AuditLog as Entry } from "../../api/admin";
import { PageHero, QueryView } from "../../components/ui";

const tone = (action: string) => (/(failed|locked|suspend|reject|deleted|revoke)/.test(action) ? "red" : /(payout|finance|adjust|refund|payment)/.test(action) ? "gold" : /(role|staff|mfa|password|payout_details)/.test(action) ? "purple" : "blue");

/** Who did what, when, from where. Super admins only; kept for a year. */
export default function AuditLog() {
  const [page, setPage] = useState(1); const [action, setAction] = useState(""); const [entityId, setEntityId] = useState("");
  const [selected, setSelected] = useState<Entry | null>(null);
  const [applied, setApplied] = useState<{ action?: string; entityId?: string }>({});
  const params = { page, limit: 20, ...applied };
  const query = useQuery({ queryKey: ["audit", params], queryFn: () => opsApi.audit(params), placeholderData: (old) => old });
  const entries = query.data?.items ?? []; const security = entries.filter((entry) => /(login|password|mfa|role|locked|session)/.test(entry.action)).length; const finance = entries.filter((entry) => /(payout|finance|refund|payment|adjust)/.test(entry.action)).length;
  const apply = () => { setPage(1); setApplied({ ...(action.trim() ? { action: action.trim() } : {}), ...(entityId.trim() ? { entityId: entityId.trim() } : {}) }); };
  const columns = [
    { title: "When", width: 170, render: (_: unknown, e: Entry) => dateLabel(e.createdAt, true) },
    { title: "Action", render: (_: unknown, e: Entry) => <Tag color={tone(e.action)}>{e.action}</Tag> },
    { title: "Actor", render: (_: unknown, e: Entry) => (e.actorEmail ? <span>{e.actorEmail}<br /><small>{e.actorRole ? titleCase(e.actorRole) : ""}</small></span> : e.actorRole ? titleCase(e.actorRole) : "System") },
    { title: "Target", render: (_: unknown, e: Entry) => (e.entityType ? <span>{e.entityType}<br /><small className="mono">{e.entityId}</small></span> : "—") },
    { title: "IP", width: 130, dataIndex: "ip", render: (v: string | null) => v || "—" },
  ];
  return (
    <div className="modern-page operations-page audit-page">
      <PageHero kicker="Security" title="Audit log" description="A permanent trail of sign-ins, approvals, money movements and permission changes. Entries are kept for 365 days.">
        <Button icon={<FiDownload />} onClick={() => exportCsv("audit-log.csv", (query.data?.items ?? []).map((e) => ({ when: e.createdAt, action: e.action, actor: e.actorEmail ?? e.actorRole, entityType: e.entityType, entityId: e.entityId, ip: e.ip, details: e.metadata })))}>Export page</Button>
      </PageHero>
      <section className="catalog-summary-grid"><article><span><FiActivity /></span><div><small>Entries found</small><strong>{query.data?.total ?? 0}</strong><em>Retained for 365 days</em></div></article><article><span><FiShield /></span><div><small>Security events</small><strong>{security}</strong><em>On this page</em></div></article><article><span><FiGlobe /></span><div><small>Finance events</small><strong>{finance}</strong><em>On this page</em></div></article><article><span><FiUser /></span><div><small>Human actors</small><strong>{new Set(entries.map((entry) => entry.actorEmail).filter(Boolean)).size}</strong><em>Distinct on this page</em></div></article></section>
      <article className="panel directory-panel catalog-directory">
        <form className="table-toolbar" onSubmit={(e) => { e.preventDefault(); apply(); }}>
          <Input prefix={<FiSearch />} placeholder="Exact action, e.g. admin.vendor_approved" value={action} onChange={(e) => setAction(e.target.value)} allowClear />
          <Input placeholder="Target id" value={entityId} onChange={(e) => setEntityId(e.target.value)} allowClear style={{ maxWidth: 300 }} />
          <Button htmlType="submit" type="primary">Filter</Button>{(applied.action || applied.entityId) && <Button onClick={() => { setAction(""); setEntityId(""); setApplied({}); setPage(1); }}>Clear</Button>}
        </form>
        <QueryView query={query} label="audit entries">
          <Table rowKey="id" rowClassName="clickable-row" onRow={(entry) => ({ onClick: () => setSelected(entry) })} columns={columns} dataSource={entries} loading={query.isFetching} scroll={{ x: 900 }} locale={{ emptyText: <Empty description="No audit entries match these filters" /> }}
            expandable={{ rowExpandable: (e) => Object.keys(e.metadata ?? {}).length > 0, expandedRowRender: (e) => <pre className="pre-wrap mono" style={{ margin: 0, padding: 14, fontSize: 12 }}>{JSON.stringify(e.metadata, null, 2)}</pre> }}
            pagination={{ current: page, pageSize: 20, total: query.data?.total, showSizeChanger: false, onChange: setPage }} />
        </QueryView>
      </article>
      <Drawer title="Audit event" size={620} open={Boolean(selected)} onClose={() => setSelected(null)} extra={selected && <Tag color={tone(selected.action)}>{selected.action}</Tag>}>
        {selected && <div className="audit-detail"><Descriptions bordered size="small" column={1} items={[{ label: "Time", children: dateLabel(selected.createdAt, true) }, { label: "Actor", children: selected.actorEmail || selected.actorRole || "System" }, { label: "Role", children: selected.actorRole ? titleCase(selected.actorRole) : "—" }, { label: "Target", children: selected.entityType ? `${selected.entityType} · ${selected.entityId ?? "—"}` : "—" }, { label: "IP address", children: selected.ip || "—" }, { label: "Request ID", children: <span className="mono">{selected.requestId || "—"}</span> }]} /><h4>Event metadata</h4>{Object.keys(selected.metadata ?? {}).length ? <pre className="audit-json pre-wrap mono">{JSON.stringify(selected.metadata, null, 2)}</pre> : <Empty description="No additional metadata" />}</div>}
      </Drawer>
    </div>
  );
}

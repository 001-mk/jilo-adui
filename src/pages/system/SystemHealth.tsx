import { useMutation, useQuery } from "@tanstack/react-query";
import { Alert, Button, Descriptions, Empty, Space, Table, Tag, message } from "../../ui";
import { FiActivity, FiAlertTriangle, FiCheckCircle, FiDatabase, FiRefreshCw, FiServer } from "react-icons/fi";
import { dateLabel } from "../../api/admin";
import { jobsApi, systemApi, type SystemHealth as Health } from "../../api/operations";
import { getAuthError } from "../../api/auth";
import { PageHero, QueryView } from "../../components/ui";

const uptime = (s: number) => (s > 86_400 ? `${Math.floor(s / 86_400)} d ${Math.floor((s % 86_400) / 3600)} h` : s > 3600 ? `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 60)} min`);

/** Whether everything the marketplace depends on is reachable, plus queues that need a person. */
export default function SystemHealth() {
  const q = useQuery({ queryKey: ["system-health"], queryFn: systemApi.health, refetchInterval: 60_000 });
  const h = q.data;
  const run = useMutation({ mutationFn: jobsApi.run, onSuccess: (r, name) => message.success(`${name}: ${Object.entries(r).map(([k, v]) => `${v} ${k}`).join(", ")}`), onError: (e) => message.error(getAuthError(e)) });
  const down = h?.services.filter((s) => !s.ok) ?? [];
  return <div className="modern-page">
    <PageHero kicker="Platform" title="System health" description="Database, cache, storage, payments, courier and email status; work stuck in queues; backups.">
      <Button icon={<FiRefreshCw />} loading={q.isFetching} onClick={() => q.refetch()}>Check now</Button>
    </PageHero>
    <QueryView query={q} label="system health">
      {h && <>
        {down.length ? <Alert type="warning" showIcon message={`${down.length} service${down.length > 1 ? "s" : ""} need attention`} description={down.map((s) => s.name).join(", ")} /> : <Alert type="success" showIcon message="All services are up" />}
        <section className="catalog-summary-grid">
          <article><span><FiServer /></span><div><small>API uptime</small><strong>{uptime(h.app.uptimeSeconds)}</strong><em>{h.app.env} · Node {h.app.node}</em></div></article>
          <article><span><FiActivity /></span><div><small>Memory</small><strong>{h.app.memoryMb} MB</strong><em>Checked {dateLabel(h.checkedAt, true)}</em></div></article>
          <article className={h.queues.staleOrders ? "attention" : ""}><span><FiAlertTriangle /></span><div><small>Orders unanswered 2+ days</small><strong>{h.queues.staleOrders}</strong><em>Sellers haven&apos;t confirmed</em></div></article>
          <article className={h.queues.failedRefunds ? "attention" : ""}><span><FiAlertTriangle /></span><div><small>Failed refunds</small><strong>{h.queues.failedRefunds}</strong><em>Retry from Returns</em></div></article>
        </section>
        <article className="panel directory-panel">
          <Table<Health["services"][number]> rowKey="name" pagination={false} dataSource={h.services} columns={[
            { title: "Service", render: (_, s) => <strong>{s.name}</strong> },
            { title: "Status", render: (_, s) => s.ok ? <Tag color="green" icon={<FiCheckCircle />}> Up</Tag> : <Tag color="red" icon={<FiAlertTriangle />}> Check</Tag> },
            { title: "Response", render: (_, s) => (s.ms ? `${s.ms} ms` : "—") },
            { title: "Details", render: (_, s) => <small className="modal-copy">{[s.info, s.detail].filter(Boolean).join(" · ") || "—"}</small> },
          ]} />
        </article>
        <article className="panel directory-panel">
          <h3 style={{ padding: "16px 16px 0" }}><FiAlertTriangle /> Integration failures (last 24 hours)</h3>
          <Space wrap style={{ padding: "8px 16px" }}>{h.integrations.byProvider.length ? h.integrations.byProvider.map((p) => <Tag key={p.provider} color="red">{p.provider}: {p.failures}</Tag>) : <Tag color="green">No failures</Tag>}</Space>
          <Table size="small" rowKey="id" dataSource={h.integrations.recent} pagination={{ pageSize: 10, hideOnSinglePage: true }} locale={{ emptyText: <Empty description="Payments, courier, email and storage calls are all succeeding" /> }} columns={[
            { title: "When", render: (_: unknown, f: Health["integrations"]["recent"][number]) => dateLabel(f.createdAt, true) },
            { title: "Service", dataIndex: "provider" },
            { title: "Operation", dataIndex: "operation" },
            { title: "Reference", render: (_: unknown, f: Health["integrations"]["recent"][number]) => f.ref ?? "—" },
            { title: "Error", render: (_: unknown, f: Health["integrations"]["recent"][number]) => <small className="modal-copy">{f.message}</small> },
          ]} />
        </article>
        <article className="panel" style={{ padding: 20 }}>
          <h3>Scheduled jobs</h3>
          <p className="modal-copy">Jobs run automatically (expiry daily at 6 am, late-dispatch check hourly). Run one now after fixing a problem, or to check its effect.</p>
          <Space wrap>
            <Button loading={run.isPending && run.variables === "product-expiry"} onClick={() => run.mutate("product-expiry")}>Run expiry check</Button>
            <Button loading={run.isPending && run.variables === "late-dispatch"} onClick={() => run.mutate("late-dispatch")}>Run late-dispatch check</Button>
          </Space>
        </article>
        <article className="panel" style={{ padding: 20 }}>
          <h3><FiDatabase /> Database & integrations</h3>
          <Descriptions size="small" column={1} bordered items={[
            { label: "PostgreSQL", children: h.database.version ?? "—" },
            { label: "Latest migration", children: h.database.lastMigration ? String(h.database.lastMigration) : "—" },
            ...h.webhooks.map((w) => ({ label: `Last ${w.provider} webhook`, children: dateLabel(w.at, true) })),
            { label: "Backups", children: h.backups },
          ]} />
        </article>
      </>}
    </QueryView>
  </div>;
}

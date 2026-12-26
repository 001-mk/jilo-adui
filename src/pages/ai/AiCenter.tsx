import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Empty, InputNumber, Progress, Segmented, Switch, Table, Tabs, Tag, Tooltip as AntTooltip, message } from "../../ui";
import { useState } from "react";
import { FiActivity, FiAlertTriangle, FiCpu, FiDollarSign, FiRefreshCw, FiZap } from "react-icons/fi";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dateLabel } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { aiAdminApi, usd, type AiCall, type AiCallStatus, type AiFeatureKey, type AiFeatureUsage, type FeatureConfig, type FeatureValues, type MarketplaceFeatureKey } from "../../api/operations";
import { useCan } from "../../components/roles";
import { PageHero, QueryView } from "../../components/ui";
import { Instructions, Recommendations } from "./AiInstructions";

const BLUE = "#2a78d6";
const INK = "#52514e";
const GRID = "#ecebe8";
const STATUS_COLOR: Record<AiCallStatus, string> = { ok: "green", refused: "gold", error: "red", blocked: "default" };
const STATUS_LABEL: Record<AiCallStatus, string> = { ok: "Answered", refused: "Declined", error: "Failed", blocked: "Blocked" };
const tokens = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const dayLabel = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00`));

function SpendTooltip({ active, payload, label }: { active?: boolean; payload?: { payload: { calls: number; costMicros: number } }[]; label?: string }) {
  if (!active || !payload?.length || !label) return null;
  const p = payload[0].payload;
  return <div className="chart-tooltip"><strong>{dayLabel(label)}</strong><span><i style={{ background: BLUE }} />Spend: <b>{usd(p.costMicros)}</b></span><small>{p.calls} call{p.calls === 1 ? "" : "s"}</small></div>;
}

function Usage() {
  const [days, setDays] = useState(30);
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["ai-usage", days, page], queryFn: () => aiAdminApi.usage({ days, page, limit: 20 }), placeholderData: (prev) => prev });
  const r = q.data;
  const label = (f: AiFeatureKey) => r?.labels[f] ?? f;
  const budgetPct = r && r.month.budgetUsd > 0 ? Math.min(100, Math.round((r.month.spendMicros / (r.month.budgetUsd * 1_000_000)) * 100)) : null;
  const failRate = r && r.totals.calls ? Math.round(((r.totals.errors + r.totals.refused) / r.totals.calls) * 100) : 0;
  return <>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
      <Segmented value={days} onChange={(v) => { setDays(Number(v)); setPage(1); }} options={[{ label: "7 days", value: 7 }, { label: "30 days", value: 30 }, { label: "90 days", value: 90 }]} />
      <Button icon={<FiRefreshCw />} loading={q.isFetching} onClick={() => q.refetch()}>Refresh</Button>
    </div>
    <QueryView query={q} label="AI usage">
      {r && <>
        {budgetPct !== null && budgetPct >= 80 && <Alert style={{ marginBottom: 12 }} type={budgetPct >= 100 ? "error" : "warning"} showIcon message={budgetPct >= 100 ? "Monthly AI budget reached: AI features are paused until next month or until you raise the budget." : `${budgetPct}% of this month's AI budget is used.`} />}
        <section className="catalog-summary-grid">
          <article><span><FiDollarSign /></span><div><small>Spend, last {r.days} days</small><strong>{usd(r.totals.costMicros)}</strong><em>This month {usd(r.month.spendMicros)}{r.month.budgetUsd > 0 ? ` of $${r.month.budgetUsd}` : " · no budget set"}</em></div></article>
          <article><span><FiActivity /></span><div><small>AI calls</small><strong>{r.totals.calls.toLocaleString("en-IN")}</strong><em>{r.totals.blocked} blocked by switches or budget</em></div></article>
          <article><span><FiCpu /></span><div><small>Tokens in / out</small><strong>{tokens.format(r.totals.inputTokens)} / {tokens.format(r.totals.outputTokens)}</strong><em>{r.totals.inputTokens ? Math.round((r.totals.cacheReadTokens / r.totals.inputTokens) * 100) : 0}% of input served from cache</em></div></article>
          <article className={failRate >= 10 ? "attention" : ""}><span><FiAlertTriangle /></span><div><small>Declined or failed</small><strong>{failRate}%</strong><em>Avg response {(r.totals.avgLatencyMs / 1000).toFixed(1)} s</em></div></article>
        </section>
        {budgetPct !== null && <article className="panel" style={{ padding: 16, marginBottom: 16 }}><small className="modal-copy">Monthly budget</small><Progress percent={budgetPct} status={budgetPct >= 100 ? "exception" : budgetPct >= 80 ? "active" : "normal"} /></article>}
        <article className="panel" style={{ padding: 20, marginBottom: 16 }}>
          <h3>Daily AI spend (USD)</h3>
          {r.byDay.length ? <ResponsiveContainer width="100%" height={220}>
            <BarChart data={r.byDay} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="day" tickFormatter={dayLabel} tick={{ fill: INK, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
              <YAxis tickFormatter={(m: number) => `$${(m / 1_000_000).toFixed(2)}`} tick={{ fill: INK, fontSize: 11 }} axisLine={false} tickLine={false} width={56} />
              <Tooltip content={<SpendTooltip />} cursor={{ fill: "#00000008" }} />
              <Bar dataKey="costMicros" fill={BLUE} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer> : <Empty description="No AI calls in this period" />}
        </article>
        <article className="panel directory-panel" style={{ marginBottom: 16 }}>
          <h3 style={{ padding: "16px 16px 0" }}>By feature</h3>
          <Table<AiFeatureUsage> rowKey="feature" pagination={false} dataSource={r.byFeature} locale={{ emptyText: <Empty description="No AI calls in this period" /> }} scroll={{ x: 640 }} columns={[
            { title: "Feature", render: (_, f) => <strong>{label(f.feature)}</strong> },
            { title: "Calls", align: "right", render: (_, f) => f.calls.toLocaleString("en-IN") },
            { title: "Not answered", align: "right", render: (_, f) => f.failed ? <Tag color="orange">{f.failed}</Tag> : "0" },
            { title: "Tokens in / out", align: "right", render: (_, f) => `${tokens.format(f.inputTokens)} / ${tokens.format(f.outputTokens)}` },
            { title: "Avg time", align: "right", render: (_, f) => `${(f.avgLatencyMs / 1000).toFixed(1)} s` },
            { title: "Cost", align: "right", render: (_, f) => <strong>{usd(f.costMicros)}</strong> },
          ]} />
        </article>
        <article className="panel directory-panel">
          <h3 style={{ padding: "16px 16px 0" }}>Activity log</h3>
          <p className="modal-copy" style={{ padding: "0 16px" }}>Every AI call: what it was for, the model, tokens, cost and outcome. Prompts and answers are not stored.</p>
          <Table<AiCall> size="small" rowKey="id" dataSource={r.recent.items} loading={q.isFetching} scroll={{ x: 820 }}
            pagination={{ current: page, pageSize: r.recent.limit, total: r.recent.total, showSizeChanger: false, onChange: setPage, hideOnSinglePage: true }}
            locale={{ emptyText: <Empty description="No AI calls in this period" /> }} columns={[
              { title: "When", render: (_, c) => dateLabel(c.createdAt, true) },
              { title: "Feature", render: (_, c) => label(c.feature) },
              { title: "Outcome", render: (_, c) => <AntTooltip title={c.error ?? undefined}><Tag color={STATUS_COLOR[c.status]}>{STATUS_LABEL[c.status]}</Tag></AntTooltip> },
              { title: "Model", render: (_, c) => <small>{c.model}{c.iterations > 1 ? ` · ${c.iterations} steps` : ""}</small> },
              { title: "Tokens in / out", align: "right", render: (_, c) => `${tokens.format(c.inputTokens + c.cacheReadTokens + c.cacheWriteTokens)} / ${tokens.format(c.outputTokens)}` },
              { title: "Time", align: "right", render: (_, c) => c.latencyMs ? `${(c.latencyMs / 1000).toFixed(1)} s` : "—" },
              { title: "Cost", align: "right", render: (_, c) => usd(c.costMicros) },
            ]} />
        </article>
      </>}
    </QueryView>
  </>;
}

function Switches() {
  const canEdit = useCan("settings.manage");
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["features"], queryFn: aiAdminApi.features });
  const [budget, setBudget] = useState<number | null>(null);
  const save = useMutation({
    mutationFn: aiAdminApi.saveFeatures,
    onSuccess: (data) => { qc.setQueryData<FeatureConfig>(["features"], data); qc.invalidateQueries({ queryKey: ["ai-usage"] }); message.success("Saved. The storefront follows within a minute."); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const c = q.data;
  const row = <K extends keyof FeatureValues>(key: K, text: string, hint?: string) => <div key={key} className="feature-switch-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, padding: "12px 0", borderBottom: "1px solid #f0ebe7" }}>
    <div><strong>{text}</strong>{hint && <div><small className="modal-copy">{hint}</small></div>}</div>
    <Switch checked={Boolean(c?.values[key])} disabled={!canEdit} loading={save.isPending && save.variables && key in save.variables} onChange={(v) => save.mutate({ [key]: v } as Partial<FeatureValues>)} />
  </div>;
  return <QueryView query={q} label="feature switches">
    {c && <>
      {!c.aiConfigured && <Alert style={{ marginBottom: 12 }} type="info" showIcon message="AI is not configured" description="Set ANTHROPIC_API_KEY on the API server to turn on AI features. Until then the storefront uses normal search and the manual workflows." />}
      {!canEdit && <Alert style={{ marginBottom: 12 }} type="info" showIcon message="You can view these switches; changing them needs the Settings permission." />}
      <article className="panel" style={{ padding: 20, marginBottom: 16 }}>
        <h3><FiZap /> AI features</h3>
        <p className="modal-copy">Model: <code>{c.model}</code>. When a feature is off, or the budget is used up, the storefront hides it and falls back to normal search and manual work.</p>
        {(Object.keys(c.ai) as AiFeatureKey[]).map((k) => row(k, c.ai[k]))}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, paddingTop: 16, flexWrap: "wrap" }}>
          <div><strong>Monthly AI budget (USD)</strong><div><small className="modal-copy">AI calls stop for the rest of the calendar month once spend reaches this. 0 = no limit.</small></div></div>
          <div style={{ display: "flex", gap: 8 }}>
            <InputNumber min={0} max={1_000_000} step={10} precision={2} prefix="$" disabled={!canEdit} value={budget ?? c.values.aiMonthlyBudgetUsd} onChange={(v) => setBudget(v ?? 0)} />
            <Button type="primary" disabled={!canEdit || budget === null || budget === c.values.aiMonthlyBudgetUsd} loading={save.isPending && save.variables?.aiMonthlyBudgetUsd !== undefined} onClick={() => budget !== null && save.mutate({ aiMonthlyBudgetUsd: budget }, { onSuccess: () => setBudget(null) })}>Save budget</Button>
          </div>
        </div>
      </article>
      <article className="panel" style={{ padding: 20 }}>
        <h3>Experimental marketplace features</h3>
        <p className="modal-copy">Modules still being built. Keep them off in production until each is finished and tested; the storefront reads these from <code>/features</code>.</p>
        {(Object.keys(c.marketplace) as MarketplaceFeatureKey[]).map((k) => row(k, c.marketplace[k]))}
      </article>
    </>}
  </QueryView>;
}

/** AI governance: usage, cost, activity log, monthly budget and feature switches. */
export default function AiCenter() {
  return <div className="modern-page">
    <PageHero kicker="Platform" title="AI & features" description="What AI costs and does, a monthly budget, and switches for every AI and experimental feature." />
    <Tabs items={[
      { key: "usage", label: "Usage & activity", children: <Usage /> },
      { key: "switches", label: "Feature switches", children: <Switches /> },
      { key: "instructions", label: "Instructions", children: <Instructions /> },
      { key: "recommendations", label: "Recommendations", children: <Recommendations /> },
    ]} />
  </div>;
}

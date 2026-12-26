import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Skeleton, message } from "../../ui";
import { FiRefreshCw, FiZap } from "react-icons/fi";
import { dateLabel } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { aiAdminApi, sellerToolsApi } from "../../api/commerce";

/** The seller's weekly AI briefing (generated Monday mornings), with an on-demand refresh once a day. */
export default function InsightsCard() {
  const client = useQueryClient();
  const ai = useQuery({ queryKey: ["ai-status"], queryFn: sellerToolsApi.aiStatus, staleTime: 10 * 60_000 });
  const insight = useQuery({ queryKey: ["seller-insights"], queryFn: aiAdminApi.insights, enabled: Boolean(ai.data?.enabled) });
  const refresh = useMutation({ mutationFn: aiAdminApi.refreshInsights, onSuccess: (d) => { client.setQueryData(["seller-insights"], d ?? { headline: null }); if (!d?.headline) message.info("Not enough activity yet for a briefing"); }, onError: (e) => message.error(getAuthError(e)) });
  if (!ai.data?.enabled) return null;
  const i = insight.data;
  return <article className="panel">
    <div className="panel-heading">
      <div><span><FiZap /> AI briefing</span><h3>{i?.headline ? "This week in your store" : "Your weekly briefing"}</h3></div>
      <Button size="small" icon={<FiRefreshCw />} loading={refresh.isPending} onClick={() => refresh.mutate()}>Refresh</Button>
    </div>
    {insight.isLoading ? <Skeleton active paragraph={{ rows: 3 }} /> : !i?.headline ? <p className="modal-copy">Every Monday you’ll get a short summary of your sales, what’s working and what to do next.</p> : <>
      <p><strong>{i.headline}</strong></p>
      {!!i.highlights?.length && <ul style={{ paddingLeft: 18, margin: "0 0 12px" }}>{i.highlights.map((h) => <li key={h}>{h}</li>)}</ul>}
      {!!i.actions?.length && <><h4 style={{ marginBottom: 6 }}>Do this week</h4><ol style={{ paddingLeft: 18, margin: 0 }}>{i.actions.map((a) => <li key={a.title}><strong>{a.title}</strong> <span className="modal-copy">{a.detail}</span></li>)}</ol></>}
      {i.createdAt && <small className="modal-copy">Generated {dateLabel(i.createdAt, true)} by AI from your store’s numbers.</small>}
    </>}
  </article>;
}

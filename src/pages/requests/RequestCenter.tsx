import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button, Empty } from "../../ui";
import { FiRefreshCw } from "react-icons/fi";
import { requestCenterApi } from "../../api/requests";
import { PageHero, QueryView } from "../../components/ui";
import { usePermissions } from "../../components/roles";

/** Everything waiting on the team, across sellers, catalog, orders, money and support. */
export default function RequestCenter() {
  const mine = usePermissions();
  const q = useQuery({ queryKey: ["request-center"], queryFn: requestCenterApi.overview, refetchInterval: 60_000 });
  const groups = (q.data?.groups ?? [])
    .map((g) => ({ ...g, items: g.items.filter((i) => i.perm.some((p) => mine.includes(p))) }))
    .filter((g) => g.items.length);
  const total = groups.reduce((s, g) => s + g.items.reduce((a, i) => a + i.count, 0), 0);
  return <div className="modern-page">
    <PageHero kicker="Operations" title="Request center" description={`One place for everything waiting on the team: seller requests, approvals, disputes, escalations and support tickets. ${total ? `${total} item${total === 1 ? "" : "s"} waiting.` : "Nothing waiting right now."}`}>
      <Button icon={<FiRefreshCw />} loading={q.isFetching} onClick={() => q.refetch()}>Refresh</Button>
    </PageHero>
    <QueryView query={q} label="the request center">
      {groups.length ? <section className="rc-groups">
        {groups.map((g) => <article key={g.title} className="panel rc-group">
          <h3>{g.title}</h3>
          {g.items.map((i) => <Link key={i.key} to={i.link} className={`rc-item ${i.count ? `has ${i.tone}` : "zero"}`}><span>{i.label}</span><strong>{i.count}</strong></Link>)}
        </article>)}
      </section> : <Empty description="Your role has no queues here" />}
    </QueryView>
  </div>;
}

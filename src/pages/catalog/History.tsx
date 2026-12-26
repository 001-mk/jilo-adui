import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Empty, Input, Table, Tag } from "../../ui";
import { dateLabel } from "../../api/admin";
import { catalogApi, REQUEST_TYPE_LABELS, type CatalogHistoryRow } from "../../api/operations";
import { PageHero, QueryView } from "../../components/ui";

const ACTION_COLORS: Record<string, string> = { submitted: "blue", approved: "green", mapped: "green", rejected: "red", revision_requested: "gold", resubmitted: "blue", merged: "purple", merged_in: "purple", joined: "cyan", cancelled: "default", under_review: "blue", edited: "default" };

/** Every step of every catalog request: who did what, and when. */
export default function CatalogHistory() {
  const [search, setSearch] = useState(""); const [page, setPage] = useState(1);
  const params = { page, limit: 30, ...(search.trim() ? { search: search.trim() } : {}) };
  const q = useQuery({ queryKey: ["catalog-history", params], queryFn: () => catalogApi.admin.history(params), placeholderData: (o) => o });
  return <div className="modern-page">
    <PageHero kicker="Catalog management" title="Approval history" description="Audit trail of catalog requests: submissions, changes asked, approvals, mappings, merges and rejections." />
    <article className="panel directory-panel">
      <div className="table-toolbar wrap"><Input.Search allowClear placeholder="Request, number or store" style={{ maxWidth: 280 }} onSearch={(v) => { setSearch(v); setPage(1); }} /></div>
      <QueryView query={q} label="history">
        <Table rowKey="id" dataSource={q.data?.items ?? []} loading={q.isFetching} locale={{ emptyText: <Empty description="Nothing yet" /> }}
          pagination={{ current: page, pageSize: 30, total: q.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
            { title: "When", render: (_: unknown, h: CatalogHistoryRow) => dateLabel(h.createdAt, true) },
            { title: "Request", render: (_: unknown, h: CatalogHistoryRow) => <span><Link to={`/catalog/requests?id=${h.requestId}&status=all`}>{h.name}</Link><br /><small className="modal-copy">{REQUEST_TYPE_LABELS[h.type]} · {h.number} · {h.storeName}</small></span> },
            { title: "Action", render: (_: unknown, h: CatalogHistoryRow) => <Tag color={ACTION_COLORS[h.action] ?? "default"}>{h.action.replace(/_/g, " ")}</Tag> },
            { title: "By", render: (_: unknown, h: CatalogHistoryRow) => `${h.actor || "—"} (${h.actorRole === "admin" ? "staff" : "seller"})` },
            { title: "Note", render: (_: unknown, h: CatalogHistoryRow) => <small className="modal-copy">{h.note ?? ""}</small> },
          ]} />
      </QueryView>
    </article>
  </div>;
}

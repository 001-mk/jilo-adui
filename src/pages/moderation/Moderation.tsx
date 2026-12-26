import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Checkbox, Empty, Input, List, Modal, Segmented, Space, Tag, message } from "../../ui";
import { useSearchParams } from "react-router-dom";
import { reportsQueueApi, type ProductReportGroup } from "../../api/operations";
import { FiCheck, FiEyeOff, FiExternalLink } from "react-icons/fi";
import { dateLabel, titleCase } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { aiAdminApi, type ModerationFlag } from "../../api/commerce";
import { PageHero, QueryView } from "../../components/ui";

const TARGET: Record<ModerationFlag["entityType"], { label: string; link: (f: ModerationFlag) => string }> = {
  review: { label: "Review", link: () => "/product/product_reviews" },
  question: { label: "Question", link: () => "/questions" },
  product: { label: "Listing", link: (f) => `/product/all_product?id=${f.entityId}` },
};

/** AI pre-screening results. Nothing is hidden automatically; staff decide here. */
function AiFlags() {
  const client = useQueryClient();
  const [state, setState] = useState<"open" | "resolved">("open"); const [type, setType] = useState<ModerationFlag["entityType"] | "all">("all"); const [page, setPage] = useState(1);
  const params = { page, limit: 20, state, ...(type !== "all" ? { type } : {}) };
  const list = useQuery({ queryKey: ["ai-flags", params], queryFn: () => aiAdminApi.flags(params), placeholderData: (old) => old });
  const resolve = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "dismiss" | "hide" }) => aiAdminApi.resolve(id, action),
    onSuccess: (_, { action }) => { message.success(action === "hide" ? "Hidden from the shop" : "Marked as fine"); ["ai-flags", "nav-counts"].forEach((k) => client.invalidateQueries({ queryKey: [k] })); },
    onError: (e) => message.error(getAuthError(e)),
  });
  return <div>
    <Alert className="page-alert" type="info" showIcon message="AI can be wrong" description="Negative but honest reviews must stay up. Hide only content that breaks the rules (abuse, spam, personal data, fake reviews)." />
    <article className="panel directory-panel">
      <div className="table-toolbar wrap">
        <Segmented value={state} onChange={(v) => { setState(v as typeof state); setPage(1); }} options={[{ value: "open", label: "To review" }, { value: "resolved", label: "Done" }]} />
        <Segmented value={type} onChange={(v) => { setType(v as typeof type); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "review", label: "Reviews" }, { value: "question", label: "Questions" }, { value: "product", label: "Listings" }]} />
      </div>
      <QueryView query={list} label="flags">
        <List<ModerationFlag> dataSource={list.data?.items ?? []} loading={list.isFetching} locale={{ emptyText: <Empty description={state === "open" ? "Nothing flagged. All clear!" : "No decisions yet"} /> }}
          pagination={{ current: page, pageSize: 20, total: list.data?.total, onChange: setPage, showSizeChanger: false }}
          renderItem={(f) => <List.Item actions={state === "open" ? [
            <Button key="ok" size="small" icon={<FiCheck />} loading={resolve.isPending && resolve.variables?.id === f.id} onClick={() => resolve.mutate({ id: f.id, action: "dismiss" })}>It’s fine</Button>,
            f.entityType === "product"
              ? <Link key="open" to={TARGET.product.link(f)}><Button size="small" icon={<FiExternalLink />}>Open listing</Button></Link>
              : <Button key="hide" size="small" danger icon={<FiEyeOff />} loading={resolve.isPending && resolve.variables?.id === f.id} onClick={() => resolve.mutate({ id: f.id, action: "hide" })}>Hide</Button>,
          ] : [<Tag key="r">{f.resolution === "hide" ? "Hidden" : "Kept"}</Tag>]}>
            <div style={{ width: "100%" }}>
              <Space size={6} wrap>
                <Tag color={f.verdict === "block" ? "red" : "orange"}>{f.verdict === "block" ? "Likely breaks rules" : "Needs a look"}</Tag>
                <Tag>{TARGET[f.entityType].label}</Tag>
                {f.categories.map((c) => <Tag key={c} color="default">{titleCase(c)}</Tag>)}
                <small className="modal-copy">{f.productName ? `on ${f.productName} · ` : ""}{dateLabel(f.createdAt, true)}</small>
              </Space>
              {f.excerpt && <p className="pre-wrap" style={{ margin: "6px 0" }}>{f.excerpt.length > 400 ? `${f.excerpt.slice(0, 400)}…` : f.excerpt}</p>}
              {f.reason && <small className="modal-copy">AI: {f.reason}</small>}
            </div>
          </List.Item>} />
      </QueryView>
    </article>
  </div>;
}

/** Trust & quality: AI pre-screening flags and listings reported by customers. */
export default function Moderation() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<"ai" | "reports">(params.get("tab") === "reports" ? "reports" : "ai");
  return <div className="modern-page">
    <PageHero kicker="Trust & quality" title="Moderation" description="AI pre-screens new reviews, questions and listings every 15 minutes; customers can report listings (counterfeit, prohibited, misleading, unsafe). Nothing is removed automatically." />
    <div className="table-toolbar wrap"><Segmented value={tab} onChange={(v) => setTab(v as "ai" | "reports")} options={[{ value: "ai", label: "AI flags" }, { value: "reports", label: "Customer reports" }]} /></div>
    {tab === "ai" ? <AiFlags /> : <CustomerReports />}
  </div>;
}

const REASON_LABELS: Record<string, string> = { counterfeit: "Counterfeit / fake", prohibited: "Prohibited item", misleading: "Misleading information", wrong_category: "Wrong category", offensive: "Offensive", expired: "Expired", unsafe: "Unsafe", other: "Other" };

function CustomerReports() {
  const client = useQueryClient();
  const [status, setStatus] = useState<"open" | "resolved" | "dismissed">("open");
  const q = useQuery({ queryKey: ["product-reports", status], queryFn: () => reportsQueueApi.list(status) });
  const [acting, setActing] = useState<{ group: ProductReportGroup; decision: "resolved" | "dismissed" } | null>(null);
  const [note, setNote] = useState(""); const [hide, setHide] = useState(true);
  const save = useMutation({
    mutationFn: () => reportsQueueApi.resolve(acting!.group.productId, { status: acting!.decision, resolution: note.trim(), hideProduct: acting!.decision === "resolved" && hide }),
    onSuccess: () => { message.success("Done"); setActing(null); client.invalidateQueries({ queryKey: ["product-reports"] }); }, onError: (e) => message.error(getAuthError(e)),
  });
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap"><Segmented value={status} onChange={(v) => setStatus(v as typeof status)} options={[{ value: "open", label: "To review" }, { value: "resolved", label: "Acted on" }, { value: "dismissed", label: "Dismissed" }]} /></div>
    <QueryView query={q} label="reports">
      <List dataSource={q.data ?? []} locale={{ emptyText: <Empty description="No reported listings" /> }} renderItem={(g) => <List.Item actions={status === "open" ? [
        <Button key="take" danger size="small" onClick={() => { setActing({ group: g, decision: "resolved" }); setNote(""); setHide(true); }}>Act…</Button>,
        <Button key="dismiss" size="small" onClick={() => { setActing({ group: g, decision: "dismissed" }); setNote(""); }}>Dismiss…</Button>,
      ] : []}>
        <List.Item.Meta title={<Space wrap><Link to={`/product/all_product?search=${encodeURIComponent(g.productName)}`}>{g.productName}</Link><Tag color="red">{g.reports} report{g.reports === 1 ? "" : "s"}</Tag><Tag>{g.storeName}</Tag>{g.productStatus !== "active" && <Tag>{titleCase(g.productStatus)}</Tag>}</Space>}
          description={<Space orientation="vertical" size={2}>{g.items.slice(0, 5).map((i) => <span key={i.id}><Tag>{REASON_LABELS[i.reason] ?? i.reason}</Tag>{i.details}<small className="modal-copy"> · {dateLabel(i.createdAt)}</small></span>)}</Space>} />
      </List.Item>} />
    </QueryView>
    <Modal open={Boolean(acting)} title={acting?.decision === "resolved" ? `Act on "${acting.group.productName}"` : "Dismiss these reports?"} okText="Save" okButtonProps={{ danger: acting?.decision === "resolved" && hide, disabled: note.trim().length < 3 }} confirmLoading={save.isPending} onCancel={() => setActing(null)} onOk={() => save.mutate()}>
      <Space orientation="vertical" style={{ width: "100%" }}>
        {acting?.decision === "resolved" && <Checkbox checked={hide} onChange={(e) => setHide(e.target.checked)}>Take the listing off the shop (the seller sees it as rejected with your note)</Checkbox>}
        <Input.TextArea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={acting?.decision === "resolved" ? "What you found, e.g. Seller could not show brand authorisation" : "Why the reports don't apply"} />
      </Space>
    </Modal>
  </article>;
}

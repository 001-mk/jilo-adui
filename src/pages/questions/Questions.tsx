import { useDeferredValue, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Empty, Input, List, Segmented, Space, Tag, message } from "../../ui";
import { FiEdit2, FiExternalLink, FiEye, FiEyeOff, FiMessageCircle, FiSearch, FiSend } from "react-icons/fi";
import { dateLabel } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { questionsApi, type ProductQuestion } from "../../api/commerce";
import { PageHero, QueryView } from "../../components/ui";
import { useIsVendor } from "../../components/roles";
import { PROJECT } from "../../config/project";

/** Questions waiting longer than this get a nudge: shoppers often decide within a day. */
const SLOW_HOURS = 24;

/** Shopper questions on product pages. Sellers answer; staff can hide abusive ones. */
export default function Questions() {
  const vendor = useIsVendor(); const client = useQueryClient();
  const [state, setState] = useState<"unanswered" | "answered" | "all">(vendor ? "unanswered" : "all");
  const [search, setSearch] = useState(""); const term = useDeferredValue(search); const [page, setPage] = useState(1);
  const params = { page, limit: 15, ...(state !== "all" ? { state } : {}), ...(term ? { search: term } : {}) };
  const list = useQuery({ queryKey: ["questions", vendor, params], queryFn: () => (vendor ? questionsApi.vendor.list(params) : questionsApi.admin.list(params)), placeholderData: (old) => old });
  const waiting = useQuery({ queryKey: ["questions", vendor, "waiting-count"], queryFn: () => questionsApi.vendor.list({ page: 1, limit: 1, state: "unanswered" }), enabled: vendor });
  const [editing, setEditing] = useState<string | null>(null);
  const refresh = () => ["questions", "nav-counts"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const moderate = useMutation({ mutationFn: ({ id, status }: { id: string; status: "published" | "hidden" }) => questionsApi.admin.moderate(id, status), onSuccess: refresh, onError: (e) => message.error(getAuthError(e)) });

  return <div className="modern-page">
    <PageHero kicker={vendor ? "Seller Hub" : "Trust & quality"} title="Product questions" description={vendor ? "Shoppers ask before they buy. Quick, clear answers appear on your product page and win sales." : "Questions shoppers ask sellers. Hide anything abusive or off-topic."} />
    <article className="panel directory-panel">
      <div className="table-toolbar wrap">
        <Input prefix={<FiSearch />} placeholder="Search question or product…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} allowClear />
        <Segmented value={state} onChange={(v) => { setState(v as typeof state); setPage(1); }} options={[{ value: "unanswered", label: vendor && waiting.data?.total ? `Waiting (${waiting.data.total})` : "Waiting" }, { value: "answered", label: "Answered" }, { value: "all", label: "All" }]} />
      </div>
      <QueryView query={list} label="questions">
        <List<ProductQuestion> dataSource={list.data?.items ?? []} loading={list.isFetching} locale={{ emptyText: <Empty description={state === "unanswered" ? "No questions waiting. Nice!" : "No questions"} /> }}
          pagination={{ current: page, pageSize: 15, total: list.data?.total, onChange: setPage, showSizeChanger: false }}
          renderItem={(q) => <List.Item actions={!vendor ? [q.status === "published"
            ? <Button key="hide" size="small" danger icon={<FiEyeOff />} onClick={() => moderate.mutate({ id: q.id, status: "hidden" })}>Hide</Button>
            : <Button key="show" size="small" icon={<FiEye />} onClick={() => moderate.mutate({ id: q.id, status: "published" })}>Show</Button>] : undefined}>
            <div style={{ width: "100%" }}>
              <Space size={6} wrap><Tag icon={<FiMessageCircle />}>{q.product?.name ?? "Product"}</Tag>{q.product?.slug && PROJECT.storefrontUrl && <a href={`${PROJECT.storefrontUrl}/products/${q.product.slug}`} target="_blank" rel="noreferrer"><small>View product <FiExternalLink /></small></a>}<small className="modal-copy">{q.userName} · {dateLabel(q.createdAt, true)}</small>{q.status === "hidden" && <Tag color="red">Hidden</Tag>}{!q.answer && Date.now() - new Date(q.createdAt).getTime() > SLOW_HOURS * 3600_000 && <Tag color="orange">Waiting over a day</Tag>}</Space>
              <p style={{ margin: "6px 0" }}><strong>Q:</strong> {q.question}</p>
              {vendor && (editing === q.id || !q.answer) ? <AnswerBox key={`${q.id}:${editing === q.id}`} question={q} onDone={() => { setEditing(null); refresh(); }} onCancel={q.answer ? () => setEditing(null) : undefined} />
                : q.answer ? <Space align="start"><p className="modal-copy" style={{ margin: 0 }}><strong>A:</strong> {q.answer}{q.answeredAt && <small> · {dateLabel(q.answeredAt)}</small>}</p>{vendor && <Button size="small" type="text" icon={<FiEdit2 />} aria-label="Edit answer" onClick={() => setEditing(q.id)} />}</Space>
                : <small className="modal-copy">Not answered yet</small>}
            </div>
          </List.Item>} />
      </QueryView>
    </article>
  </div>;
}

function AnswerBox({ question, onDone, onCancel }: { question: ProductQuestion; onDone: () => void; onCancel?: () => void }) {
  const [text, setText] = useState(question.answer ?? "");
  const ready = text.trim().length >= 2 && text.trim() !== (question.answer ?? "");
  const send = useMutation({ mutationFn: () => questionsApi.vendor.answer(question.id, text.trim()), onSuccess: () => { message.success(question.answer ? "Answer updated" : "Answer published. The shopper is notified."); onDone(); }, onError: (e) => message.error(getAuthError(e)) });
  return <Space orientation="vertical" style={{ width: "100%" }} size={4}>
    <Space.Compact style={{ width: "100%" }}>
      <Input.TextArea autoSize={{ minRows: 1, maxRows: 4 }} maxLength={1000} value={text} autoFocus={Boolean(onCancel)} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && ready && !send.isPending) send.mutate(); }} placeholder="Write a helpful answer (shown publicly; Ctrl+Enter to publish)" />
      <Button type="primary" icon={<FiSend />} disabled={!ready} loading={send.isPending} onClick={() => send.mutate()}>{question.answer ? "Update" : "Answer"}</Button>
    </Space.Compact>
    {onCancel && <Button size="small" type="link" style={{ padding: 0 }} onClick={onCancel}>Cancel</Button>}
  </Space>;
}

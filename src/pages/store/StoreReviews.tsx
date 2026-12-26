import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Empty, Image, Input, Modal, Popconfirm, Rate, Segmented, Select, Space, Table, Tag, message } from "../../ui";
import { FiCornerDownRight, FiExternalLink, FiStar } from "react-icons/fi";
import { dateLabel, vendorPortalApi, type Review } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { PageHero, QueryView, StatusTag } from "../../components/ui";

const STOREFRONT = (import.meta.env.VITE_STOREFRONT_URL || "").replace(/\/+$/, "");
/** Starting points: sellers edit them before posting. */
const STARTERS = {
  thanks: "Thank you for your review! We're glad you liked it.",
  sorry: "We're sorry this didn't meet your expectations. Please write to us from your order page so we can make it right.",
  fixed: "Thank you for telling us. We've looked into this and ",
};

export default function StoreReviews() {
  const client = useQueryClient(); const [page, setPage] = useState(1);
  const [rating, setRating] = useState<string>(""); const [replied, setReplied] = useState<string>(""); const [search, setSearch] = useState("");
  const [replying, setReplying] = useState<Review | null>(null); const [text, setText] = useState("");
  const params = { page, limit: 10, ...(rating ? { rating } : {}), ...(replied ? { replied } : {}), ...(search ? { search } : {}) };
  const query = useQuery({ queryKey: ["store-reviews", params], queryFn: () => vendorPortalApi.reviews(params), placeholderData: (old) => old });
  const s = query.data?.summary;
  const refresh = () => client.invalidateQueries({ queryKey: ["store-reviews"] });
  const reply = useMutation({ mutationFn: (comment: string) => vendorPortalApi.reply(replying!.id, comment), onSuccess: (_, comment) => { message.success(comment ? "Reply posted. It shows under the review in the shop." : "Reply removed"); setReplying(null); setText(""); void refresh(); }, onError: (e) => message.error(getAuthError(e)) });
  const reset = (fn: () => void) => { fn(); setPage(1); };
  const columns = [
    { title: "Product", width: 200, render: (_: unknown, r: Review) => <span><strong>{r.product?.name ?? "—"}</strong>{r.product?.slug && STOREFRONT && <><br /><a href={`${STOREFRONT}/products/${r.product.slug}#reviews`} target="_blank" rel="noreferrer"><small>View in shop <FiExternalLink /></small></a></>}</span> },
    { title: "Review", render: (_: unknown, r: Review) => <Space orientation="vertical" size={2}>
      <Space size={6} wrap><Rate disabled value={r.rating} style={{ fontSize: 13 }} />{r.isVerifiedPurchase && <Tag color="green">Verified purchase</Tag>}{r.rating <= 2 && !r.vendorReply && <Tag color="volcano">Needs a reply</Tag>}</Space>
      {r.title && <strong>{r.title}</strong>}<span className="pre-wrap">{r.comment}</span>
      {r.images.length > 0 && <Image.PreviewGroup><Space>{r.images.map((src) => <Image key={src} src={src} width={48} height={48} style={{ objectFit: "cover" }} />)}</Space></Image.PreviewGroup>}
      <small>— {r.userName}</small>
      {r.vendorReply && <span className="pre-wrap review-reply"><FiCornerDownRight /> You: {r.vendorReply}</span>}
    </Space> },
    { title: "Date", width: 120, render: (_: unknown, r: Review) => dateLabel(r.createdAt) },
    { title: "Status", width: 120, render: (_: unknown, r: Review) => <span><StatusTag value={r.status} />{r.status !== "published" && <><br /><small className="modal-copy">Not shown to shoppers</small></>}</span> },
    { title: "", width: 120, render: (_: unknown, r: Review) => <Button size="small" type={!r.vendorReply && r.rating <= 2 ? "primary" : "default"} onClick={() => { setReplying(r); setText(r.vendorReply ?? ""); }}>{r.vendorReply ? "Edit reply" : "Reply"}</Button> },
  ];
  const filtered = Boolean(rating || replied || search);
  return (
    <div className="modern-page">
      <PageHero kicker="Seller Hub" title="Customer reviews" description="See what shoppers say about your products and reply publicly. Your reply appears under the review in the shop." />
      {s && s.total > 0 && <section className="rating-summary">
        <div className="review-score"><strong>{s.average.toFixed(1)}</strong><Rate disabled allowHalf value={Math.round(s.average * 2) / 2} style={{ fontSize: 14 }} /><small>{s.total} published review{s.total === 1 ? "" : "s"}</small></div>
        <div className="review-bars">{(["5", "4", "3", "2", "1"] as const).map((k) => { const n = s.stars[k] ?? 0; return <button type="button" key={k} className={rating === k ? "on" : ""} onClick={() => reset(() => setRating(rating === k ? "" : k))} aria-label={`Show ${k}-star reviews`}>
          <span>{k} <FiStar /></span><span className="review-bar"><span style={{ width: `${s.total ? (n / s.total) * 100 : 0}%` }} /></span><span>{n}</span></button>; })}</div>
        <div className="review-score"><strong>{s.unreplied}</strong><small>without your reply</small>{s.unreplied > 0 && <Button size="small" onClick={() => reset(() => setReplied("no"))}>Show them</Button>}</div>
      </section>}
      {s && s.unrepliedLow > 0 && replied !== "no" && <Alert className="page-alert" type="warning" showIcon message={`${s.unrepliedLow} low rating${s.unrepliedLow === 1 ? "" : "s"} without a reply`} description="A calm, helpful reply to a 1–2 star review shows future shoppers you care, and often turns the customer around." action={<Button size="small" onClick={() => reset(() => { setRating(""); setReplied("no"); })}>Reply now</Button>} />}
      <article className="panel directory-panel">
        <div className="table-toolbar wrap">
          <Input.Search allowClear placeholder="Product or words in the review" style={{ maxWidth: 280 }} onSearch={(v) => reset(() => setSearch(v.trim()))} />
          <Select value={rating} style={{ minWidth: 140 }} onChange={(v: string) => reset(() => setRating(v))} aria-label="Rating" options={[{ value: "", label: "All ratings" }, ...["5", "4", "3", "2", "1"].map((k) => ({ value: k, label: `${k} star${k === "1" ? "" : "s"}` }))]} />
          <Segmented value={replied} onChange={(v) => reset(() => setReplied(String(v)))} options={[{ value: "", label: "All" }, { value: "no", label: "Not replied" }, { value: "yes", label: "Replied" }]} />
          {filtered && <Button type="link" onClick={() => reset(() => { setRating(""); setReplied(""); setSearch(""); })}>Clear filters</Button>}
        </div>
        <QueryView query={query} label="reviews"><Table rowKey="id" columns={columns} dataSource={query.data?.items} loading={query.isFetching} scroll={{ x: 900 }}
          locale={{ emptyText: <Empty description={filtered ? "No reviews match these filters" : "No reviews yet. They appear here after customers receive their orders."} /> }}
          pagination={{ current: page, pageSize: 10, total: query.data?.total, showSizeChanger: false, hideOnSinglePage: true, onChange: setPage }} /></QueryView>
      </article>
      <Modal open={Boolean(replying)} title={replying?.vendorReply ? "Edit your reply" : "Reply to review"} onCancel={() => setReplying(null)} width={600}
        footer={replying && <Space>
          {replying.vendorReply && <Popconfirm title="Remove your reply?" description="The review stays; only your answer is removed." okText="Remove" okButtonProps={{ danger: true }} onConfirm={() => reply.mutate("")}><Button danger>Remove reply</Button></Popconfirm>}
          <Button onClick={() => setReplying(null)}>Cancel</Button>
          <Button type="primary" loading={reply.isPending} disabled={text.trim().length < 2 || text.trim() === (replying.vendorReply ?? "")} onClick={() => reply.mutate(text.trim())}>Post reply</Button>
        </Space>}>
        {replying && <div className="review-quote"><Rate disabled value={replying.rating} style={{ fontSize: 12 }} />{replying.title && <strong>{replying.title}</strong>}<span className="pre-wrap">“{replying.comment}”</span><small>— {replying.userName}, about {replying.product?.name ?? "your product"}</small></div>}
        {!replying?.vendorReply && <Space wrap style={{ marginBottom: 8 }}><small className="modal-copy">Start with:</small>
          <Button size="small" onClick={() => setText(STARTERS.thanks)}>Thank you</Button>
          <Button size="small" onClick={() => setText(STARTERS.sorry)}>Sorry</Button>
          <Button size="small" onClick={() => setText(STARTERS.fixed)}>We fixed it</Button></Space>}
        <Input.TextArea rows={5} maxLength={2000} showCount value={text} onChange={(e) => setText(e.target.value)} placeholder="Thank the customer or address their concern. Everyone can read it, so keep it polite and don't share personal details." />
      </Modal>
    </div>
  );
}


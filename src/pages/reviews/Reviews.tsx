import { useDeferredValue, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Avatar, Button, Drawer, Empty, Image, Input, Modal, Rate, Segmented, Space, Table, Tag, message } from "../../ui";
import { FiCheck, FiEye, FiEyeOff, FiMessageSquare, FiSearch, FiShield, FiStar } from "react-icons/fi";
import { adminApi, dateLabel, type Moderation, type Review } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { PageHero, QueryView, StatusTag } from "../../components/ui";
import { useCanModerate } from "../../components/roles";

type Filter = Moderation | "all";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All reviews" }, { value: "published", label: "Published" },
  { value: "hidden", label: "Hidden" }, { value: "pending", label: "Pending" },
];

export default function Reviews() {
  const client = useQueryClient(); const canManage = useCanModerate();
  const [status, setStatus] = useState<Filter>("all"); const [search, setSearch] = useState(""); const term = useDeferredValue(search);
  const [page, setPage] = useState(1); const [selected, setSelected] = useState<Review | null>(null);
  const params = { page, limit: 10, ...(status !== "all" ? { status } : {}), ...(term ? { search: term } : {}) };
  const query = useQuery({ queryKey: ["reviews", params], queryFn: () => adminApi.reviews.list(params), placeholderData: (old) => old });
  const items = query.data?.items ?? [];
  const metrics = useMemo(() => ({
    average: items.length ? items.reduce((total, review) => total + review.rating, 0) / items.length : 0,
    verified: items.filter((review) => review.isVerifiedPurchase).length,
    replies: items.filter((review) => review.vendorReply).length,
    hidden: items.filter((review) => review.status === "hidden").length,
  }), [items]);
  const moderate = useMutation({
    mutationFn: ({ id, to }: { id: string; to: Moderation }) => adminApi.reviews.moderate(id, to),
    onSuccess: (review, { to }) => { message.success(to === "published" ? "Review published" : "Review hidden"); setSelected((current) => current?.id === review.id ? review : current); client.invalidateQueries({ queryKey: ["reviews"] }); },
    onError: (error) => message.error(getAuthError(error)),
  });
  const confirmHide = (review: Review) => Modal.confirm({ title: "Hide this review?", content: "It will disappear from the storefront and stop contributing to the product rating. You can publish it again later.", okText: "Hide review", okButtonProps: { danger: true }, onOk: () => moderate.mutateAsync({ id: review.id, to: "hidden" }) });
  const actions = (review: Review) => <Space onClick={(event) => event.stopPropagation()}>
    <Button size="small" icon={<FiEye />} onClick={() => setSelected(review)}>View</Button>
    {canManage && review.status !== "published" && <Button size="small" type="primary" icon={<FiCheck />} loading={moderate.isPending && moderate.variables?.id === review.id} onClick={() => moderate.mutate({ id: review.id, to: "published" })}>Publish</Button>}
    {canManage && review.status !== "hidden" && <Button size="small" danger icon={<FiEyeOff />} loading={moderate.isPending && moderate.variables?.id === review.id} onClick={() => confirmHide(review)}>Hide</Button>}
  </Space>;
  const columns = [
    { title: "Customer", width: 170, render: (_: unknown, review: Review) => <div className="person-cell"><Avatar>{review.userName[0]?.toUpperCase()}</Avatar><span><strong>{review.userName}</strong><small>{review.isVerifiedPurchase ? "Verified buyer" : "Customer"}</small></span></div> },
    { title: "Review", render: (_: unknown, review: Review) => <div className="review-summary"><Space size={6}><Rate disabled value={review.rating} style={{ fontSize: 13 }} /><strong>{review.rating}.0</strong></Space><span>{review.title || review.comment}</span><small>{review.title ? review.comment : "No separate title"}</small></div> },
    { title: "Product", width: 180, render: (_: unknown, review: Review) => <strong>{review.product?.name ?? "Unavailable product"}</strong> },
    { title: "Reply", width: 100, render: (_: unknown, review: Review) => review.vendorReply ? <Tag color="orange">Replied</Tag> : <span className="modal-copy">No reply</span> },
    { title: "Status", width: 115, render: (_: unknown, review: Review) => <StatusTag value={review.status} /> },
    { title: "Submitted", width: 115, render: (_: unknown, review: Review) => dateLabel(review.createdAt) },
    { title: "Actions", width: 235, render: (_: unknown, review: Review) => actions(review) },
  ];

  return <div className="modern-page review-page">
    <PageHero kicker="Trust & quality" title="Product reviews" description="Protect authentic customer feedback, moderate abuse, and monitor seller engagement.">
      <div className="page-stat"><strong>{query.data?.total ?? 0}</strong><span>{status === "all" ? "Reviews found" : status}</span></div>
    </PageHero>
    <section className="catalog-summary-grid review-summary-grid">
      <article><span><FiStar /></span><div><small>Average rating</small><strong>{metrics.average ? metrics.average.toFixed(1) : "—"}</strong><em>On this page</em></div></article>
      <article><span><FiShield /></span><div><small>Verified buyers</small><strong>{metrics.verified}</strong><em>Of {items.length} shown</em></div></article>
      <article><span><FiMessageSquare /></span><div><small>Seller replies</small><strong>{metrics.replies}</strong><em>On this page</em></div></article>
      <article className={metrics.hidden ? "attention" : ""}><span><FiEyeOff /></span><div><small>Hidden content</small><strong>{metrics.hidden}</strong><em>In the current results</em></div></article>
    </section>
    <article className="panel directory-panel review-directory">
      <div className="table-toolbar wrap review-toolbar">
        <Input prefix={<FiSearch />} placeholder="Search review, customer, or product…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} allowClear />
        <Segmented value={status} options={FILTERS} onChange={(value) => { setStatus(value as Filter); setPage(1); }} />
      </div>
      <QueryView query={query} label="product reviews"><Table rowKey="id" rowClassName="clickable-row" onRow={(review) => ({ onClick: () => setSelected(review) })} columns={columns} dataSource={items} loading={query.isFetching} scroll={{ x: 1120 }} locale={{ emptyText: <Empty description="No reviews match these filters" /> }} pagination={{ current: page, pageSize: 10, total: query.data?.total, showSizeChanger: false, onChange: setPage, showTotal: (total) => `${total} reviews` }} /></QueryView>
    </article>
    <Drawer title="Review details" size={560} open={Boolean(selected)} onClose={() => setSelected(null)} extra={selected && <StatusTag value={selected.status} />}>
      {selected && <div className="review-detail">
        <div className="review-detail-head"><Avatar size={48}>{selected.userName[0]?.toUpperCase()}</Avatar><div><strong>{selected.userName}</strong><small>{dateLabel(selected.createdAt, true)}</small></div>{selected.isVerifiedPurchase && <Tag color="green"><FiShield /> Verified purchase</Tag>}</div>
        <div className="review-rating"><Rate disabled value={selected.rating} /><strong>{selected.rating} out of 5</strong></div>
        <section><small>PRODUCT</small><h3>{selected.product?.name ?? "Unavailable product"}</h3></section>
        <section><small>CUSTOMER REVIEW</small>{selected.title && <h3>{selected.title}</h3>}<p className="pre-wrap">{selected.comment}</p></section>
        {selected.images.length > 0 && <Image.PreviewGroup><div className="review-images">{selected.images.map((source) => <Image key={source} src={source} width={92} height={92} style={{ objectFit: "cover", borderRadius: 12 }} />)}</div></Image.PreviewGroup>}
        <section className="seller-reply"><small>SELLER RESPONSE</small>{selected.vendorReply ? <p className="pre-wrap">{selected.vendorReply}</p> : <p className="modal-copy">The seller has not replied yet.</p>}</section>
        {canManage && <Space wrap>{selected.status !== "published" && <Button type="primary" icon={<FiCheck />} loading={moderate.isPending && moderate.variables?.id === selected.id} onClick={() => moderate.mutate({ id: selected.id, to: "published" })}>Publish review</Button>}{selected.status !== "hidden" && <Button danger icon={<FiEyeOff />} loading={moderate.isPending && moderate.variables?.id === selected.id} onClick={() => confirmHide(selected)}>Hide review</Button>}</Space>}
      </div>}
    </Drawer>
  </div>;
}

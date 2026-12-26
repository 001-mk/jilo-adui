import { useDeferredValue, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Avatar, Button, Drawer, Empty, Input, Modal, Segmented, Space, Table, message } from "../../ui";
import { FiCheck, FiClock, FiEye, FiEyeOff, FiFileText, FiSearch } from "react-icons/fi";
import { adminApi, dateLabel, type BlogComment, type Moderation } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { PageHero, QueryView, StatusTag } from "../../components/ui";
import { useCanModerate } from "../../components/roles";

type Filter = Moderation | "all";

export default function BlogComments() {
  const client = useQueryClient(); const canManage = useCanModerate();
  const [status, setStatus] = useState<Filter>("pending"); const [page, setPage] = useState(1);
  const [search, setSearch] = useState(""); const term = useDeferredValue(search); const [selected, setSelected] = useState<BlogComment | null>(null);
  const params = { page, limit: 10, ...(status !== "all" ? { status } : {}), ...(term ? { search: term } : {}) };
  const query = useQuery({ queryKey: ["blog-comments", params], queryFn: () => adminApi.comments.list(params), placeholderData: (old) => old });
  const items = query.data?.items ?? [];
  const act = useMutation({
    mutationFn: ({ id, to }: { id: string; to: Moderation }) => adminApi.comments.moderate(id, to),
    onSuccess: (comment, { to }) => { message.success(to === "published" ? "Comment approved" : "Comment hidden"); setSelected((current) => current?.id === comment.id ? comment : current); client.invalidateQueries({ queryKey: ["blog-comments"] }); },
    onError: (error) => message.error(getAuthError(error)),
  });
  const hide = (comment: BlogComment) => Modal.confirm({ title: "Hide this comment?", content: "The comment will no longer appear below the blog post. You can approve it again later.", okText: "Hide comment", okButtonProps: { danger: true }, onOk: () => act.mutateAsync({ id: comment.id, to: "hidden" }) });
  const pending = items.filter((comment) => comment.status === "pending").length;
  const published = items.filter((comment) => comment.status === "published").length;
  const hidden = items.filter((comment) => comment.status === "hidden").length;
  const posts = new Set(items.map((comment) => comment.blogId)).size;
  const actions = (comment: BlogComment) => <Space onClick={(event) => event.stopPropagation()}>
    <Button size="small" icon={<FiEye />} onClick={() => setSelected(comment)}>View</Button>
    {canManage && comment.status !== "published" && <Button size="small" type="primary" icon={<FiCheck />} loading={act.isPending && act.variables?.id === comment.id} onClick={() => act.mutate({ id: comment.id, to: "published" })}>Approve</Button>}
    {canManage && comment.status !== "hidden" && <Button size="small" danger icon={<FiEyeOff />} loading={act.isPending && act.variables?.id === comment.id} onClick={() => hide(comment)}>Hide</Button>}
  </Space>;
  const columns = [
    { title: "Author", width: 170, render: (_: unknown, comment: BlogComment) => <div className="person-cell"><Avatar>{comment.userName[0]?.toUpperCase()}</Avatar><span><strong>{comment.userName}</strong><small>Blog reader</small></span></div> },
    { title: "Comment", render: (_: unknown, comment: BlogComment) => <div className="comment-summary"><span>{comment.comment}</span><small>{comment.comment.length} characters</small></div> },
    { title: "Blog post", width: 220, render: (_: unknown, comment: BlogComment) => <strong>{comment.blog?.title ?? "Unavailable post"}</strong> },
    { title: "Submitted", width: 115, render: (_: unknown, comment: BlogComment) => dateLabel(comment.createdAt) },
    { title: "Status", width: 110, render: (_: unknown, comment: BlogComment) => <StatusTag value={comment.status} /> },
    { title: "Actions", width: 235, render: (_: unknown, comment: BlogComment) => actions(comment) },
  ];
  return <div className="modern-page content-page comment-page">
    <PageHero kicker="Community moderation" title="Blog comments" description="Review reader conversations before they appear publicly and quickly remove unwanted content.">
      <div className="page-stat"><strong>{query.data?.total ?? 0}</strong><span>{status === "all" ? "Comments found" : status}</span></div>
    </PageHero>
    <section className="catalog-summary-grid"><article className={pending ? "attention" : ""}><span><FiClock /></span><div><small>Waiting</small><strong>{pending}</strong><em>On this page</em></div></article><article><span><FiCheck /></span><div><small>Approved</small><strong>{published}</strong><em>Visible to readers</em></div></article><article><span><FiEyeOff /></span><div><small>Hidden</small><strong>{hidden}</strong><em>Removed from discussion</em></div></article><article><span><FiFileText /></span><div><small>Posts discussed</small><strong>{posts}</strong><em>On this page</em></div></article></section>
    <article className="panel directory-panel catalog-directory"><div className="table-toolbar wrap"><Input prefix={<FiSearch />} placeholder="Search comment, author, or post…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} allowClear /><Segmented value={status} onChange={(value) => { setStatus(value as Filter); setPage(1); }} options={[{ value: "pending", label: "Waiting" }, { value: "published", label: "Approved" }, { value: "hidden", label: "Hidden" }, { value: "all", label: "All" }]} /></div>
      <QueryView query={query} label="blog comments"><Table rowKey="id" rowClassName="clickable-row" onRow={(comment) => ({ onClick: () => setSelected(comment) })} columns={columns} dataSource={items} loading={query.isFetching} scroll={{ x: 1050 }} locale={{ emptyText: <Empty description="No comments match these filters" /> }} pagination={{ current: page, pageSize: 10, total: query.data?.total, showSizeChanger: false, onChange: setPage, showTotal: (total) => `${total} comments` }} /></QueryView>
    </article>
    <Drawer title="Comment details" size={520} open={Boolean(selected)} onClose={() => setSelected(null)} extra={selected && <StatusTag value={selected.status} />}>
      {selected && <div className="review-detail"><div className="review-detail-head"><Avatar size={48}>{selected.userName[0]?.toUpperCase()}</Avatar><div><strong>{selected.userName}</strong><small>{dateLabel(selected.createdAt, true)}</small></div></div><section><small>BLOG POST</small><h3>{selected.blog?.title ?? "Unavailable post"}</h3></section><section><small>READER COMMENT</small><p className="pre-wrap">{selected.comment}</p></section>{canManage && <Space wrap>{selected.status !== "published" && <Button type="primary" icon={<FiCheck />} loading={act.isPending && act.variables?.id === selected.id} onClick={() => act.mutate({ id: selected.id, to: "published" })}>Approve comment</Button>}{selected.status !== "hidden" && <Button danger icon={<FiEyeOff />} loading={act.isPending && act.variables?.id === selected.id} onClick={() => hide(selected)}>Hide comment</Button>}</Space>}</div>}
    </Drawer>
  </div>;
}

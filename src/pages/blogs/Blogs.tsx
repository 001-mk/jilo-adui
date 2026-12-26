import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Avatar, Button, Drawer, Empty, Form, Input, Popconfirm, Segmented, Select, Skeleton, Space, Switch, Table, message } from "../../ui";
import SharedRichText from "../../components/RichText";
import { FiEdit2, FiEye, FiFileText, FiPlus, FiSearch, FiTag, FiTrash2 } from "react-icons/fi";
import { adminApi, dateLabel, type Blog } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { ImageInput, PageHero, QueryView, StatusTag } from "../../components/ui";
import { useCan } from "../../components/roles";

type FormValues = Pick<Blog, "title" | "excerpt" | "tags" | "isPublished"> & { coverImageUrl?: string | null; content: string };

const RichText = (props: { value?: string; onChange?: (html: string) => void }) => <SharedRichText {...props} placeholder="Write the post…" />;

function BlogEditor({ blogId, onClose }: { blogId: string | null; onClose: () => void }) {
  const client = useQueryClient(); const [form] = Form.useForm<FormValues>(); const isNew = blogId === "new";
  const blog = useQuery({ queryKey: ["blog", blogId], queryFn: () => adminApi.blogs.get(blogId!), enabled: Boolean(blogId) && !isNew });
  useEffect(() => {
    if (isNew) form.setFieldsValue({ title: "", excerpt: "", tags: [], isPublished: false, coverImageUrl: null, content: "" });
    else if (blog.data) form.setFieldsValue({ ...blog.data, content: blog.data.content ?? "" });
  }, [blogId, blog.data]);
  const save = useMutation({
    mutationFn: (v: FormValues) => { const data = { ...v, coverImageUrl: v.coverImageUrl || null }; return isNew ? adminApi.blogs.create(data) : adminApi.blogs.update(blogId!, data); },
    onSuccess: (b) => { message.success(b.isPublished ? "Post published" : "Draft saved"); client.invalidateQueries({ queryKey: ["blogs"] }); client.invalidateQueries({ queryKey: ["blog", b.id] }); onClose(); },
    onError: (e) => message.error(getAuthError(e)),
  });
  return <Drawer size={900} open={Boolean(blogId)} onClose={onClose} forceRender title={isNew ? "New post" : "Edit post"} extra={<Button type="primary" loading={save.isPending} onClick={() => form.submit()}>Save</Button>}>
    {!isNew && blog.isLoading ? <Skeleton active paragraph={{ rows: 12 }} /> : <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
      <Form.Item name="title" label="Title" rules={[{ required: true, min: 3, max: 200 }]}><Input size="large" /></Form.Item>
      <Form.Item name="coverImageUrl" label="Cover image"><ImageInput folder="blogs" /></Form.Item>
      <Form.Item name="excerpt" label="Excerpt" extra="Shown on the blog list and in search results."><Input.TextArea rows={2} maxLength={500} showCount /></Form.Item>
      <Form.Item name="content" label="Content" rules={[{ required: true, min: 10, message: "Write at least a few words" }]}><RichText /></Form.Item>
      <div className="form-grid">
        <Form.Item name="tags" label="Tags"><Select mode="tags" maxCount={20} tokenSeparators={[","]} /></Form.Item>
        <Form.Item name="isPublished" label="Published" valuePropName="checked"><Switch /></Form.Item>
      </div>
    </Form>}
  </Drawer>;
}

export default function Blogs() {
  const client = useQueryClient(); const canManage = useCan("content.manage"); const [page, setPage] = useState(1); const [editing, setEditing] = useState<string | null>(null);
  const [search, setSearch] = useState(""); const [status, setStatus] = useState<"all" | "published" | "draft">("all");
  const query = useQuery({ queryKey: ["blogs", page, search], queryFn: () => adminApi.blogs.list({ page, limit: 10, ...(search.trim() ? { search: search.trim() } : {}) }), placeholderData: (old) => old });
  const posts = query.data?.items ?? []; const shown = status === "all" ? posts : posts.filter((post) => post.isPublished === (status === "published"));
  const published = posts.filter((post) => post.isPublished).length; const tags = new Set(posts.flatMap((post) => post.tags)).size;
  const onError = (e: unknown) => message.error(getAuthError(e)); const refresh = () => client.invalidateQueries({ queryKey: ["blogs"] });
  const publish = useMutation({ mutationFn: ({ id, isPublished }: { id: string; isPublished: boolean }) => adminApi.blogs.update(id, { isPublished }), onSuccess: refresh, onError });
  const remove = useMutation({ mutationFn: adminApi.blogs.remove, onSuccess: () => { message.success("Post deleted"); refresh(); }, onError });
  const columns = [
    { title: "Post", render: (_: unknown, b: Blog) => <div className="person-cell"><Avatar shape="square" size={44} src={b.coverImageUrl} icon={<FiFileText />} /><span><strong>{b.title}</strong><small>{b.excerpt || `/${b.slug}`}</small></span></div> },
    { title: "Status", render: (_: unknown, b: Blog) => <StatusTag value={b.isPublished ? "published" : "draft"} /> },
    { title: "Published", dataIndex: "publishedAt", render: (v: string | null) => dateLabel(v) },
    { title: "Created", dataIndex: "createdAt", render: (v: string) => dateLabel(v) },
    ...(canManage ? [{ title: "", width: 150, render: (_: unknown, b: Blog) => <Space>
      <Switch size="small" checked={b.isPublished} onChange={(isPublished) => publish.mutate({ id: b.id, isPublished })} title="Published" />
      <Button size="small" icon={<FiEdit2 />} onClick={() => setEditing(b.id)} title="Edit" />
      <Popconfirm title="Delete this post and its comments?" onConfirm={() => remove.mutate(b.id)}><Button size="small" danger icon={<FiTrash2 />} title="Delete" /></Popconfirm>
    </Space> }] : []),
  ];
  return <div className="modern-page content-page blog-page">
    <PageHero kicker="Content" title="Blog" description="Stories, recipes and guides for the storefront. Drafts stay private until published.">
      {canManage && <Button type="primary" icon={<FiPlus />} onClick={() => setEditing("new")}>New post</Button>}
    </PageHero>
    <section className="catalog-summary-grid"><article><span><FiFileText /></span><div><small>Posts found</small><strong>{query.data?.total ?? 0}</strong><em>Stories, guides and recipes</em></div></article><article><span><FiEye /></span><div><small>Published</small><strong>{published}</strong><em>On this page</em></div></article><article><span><FiEdit2 /></span><div><small>Drafts</small><strong>{posts.length - published}</strong><em>Still being prepared</em></div></article><article><span><FiTag /></span><div><small>Topics</small><strong>{tags}</strong><em>Unique tags on this page</em></div></article></section>
    <article className="panel directory-panel catalog-directory"><div className="table-toolbar wrap"><Input prefix={<FiSearch />} placeholder="Search title or content…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} allowClear /><Segmented value={status} onChange={(value) => setStatus(value as "all" | "published" | "draft")} options={[{ value: "all", label: "All" }, { value: "published", label: "Published" }, { value: "draft", label: "Drafts" }]} /></div><QueryView query={query} label="posts"><Table rowKey="id" columns={columns} dataSource={shown} loading={query.isFetching} scroll={{ x: 800 }} locale={{ emptyText: <Empty description="No posts match these filters" /> }} pagination={{ current: page, pageSize: 10, total: query.data?.total, showSizeChanger: false, onChange: setPage, showTotal: (total) => `${total} posts` }} /></QueryView></article>
    {canManage && <BlogEditor blogId={editing} onClose={() => setEditing(null)} />}
  </div>;
}

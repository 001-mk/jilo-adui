import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Alert, Button, DatePicker, Drawer, Empty, Form, Input, InputNumber, Modal, Segmented, Space, Switch, Table, Tabs, Tag, Tooltip, message } from "../../ui";
import dayjs, { type Dayjs } from "dayjs";
import { FiAlertTriangle, FiBell, FiDownload, FiEdit2, FiExternalLink, FiFileText, FiGlobe, FiMail, FiPlus, FiShield, FiTool, FiTrash2 } from "react-icons/fi";
import { dateLabel } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { agreementApi, reportsApi, siteApi, type AnnouncementSettings, type CmsPage, type CmsPageRow, type GeneralSettings, type MaintenanceSettings, type SiteSettings as Settings, type Subscriber } from "../../api/operations";
import { PageHero, QueryView } from "../../components/ui";
import { useCan } from "../../components/roles";
import { CollectionsEditor, FooterEditor, NavigationEditor } from "./LayoutSettings";

const TABS = ["general", "status", "navigation", "footer", "collections", "pages", "agreement", "newsletter"] as const;
type Tab = (typeof TABS)[number];
const STORE_URL = (import.meta.env.VITE_STOREFRONT_URL as string | undefined)?.replace(/\/+$/, "") ?? "";
/** Same rule as the API: a link in the announcement bar stays on this site. */
const SITE_PATH = /^\/[\w\-/?=&%.]*$/;
/** Pages shorter than this are placeholders (the API seeds the legal pages empty). */
const EMPTY_PAGE = 50;

/** What shoppers see around the catalog: store details, maintenance, announcement, menus, pages, seller agreement and newsletter. */
export default function SiteSettings() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = (TABS as readonly string[]).includes(params.get("tab") ?? "") ? (params.get("tab") as Tab) : "general";
  const go = (t: Tab) => setParams((p) => { const n = new URLSearchParams(p); if (t === "general") n.delete("tab"); else n.set("tab", t); return n; }, { replace: true });
  const settings = useQuery({ queryKey: ["site-settings"], queryFn: siteApi.get });
  const s = settings.data;
  const withSettings = (render: (s: Settings) => ReactNode) => <QueryView query={settings} label="website settings">{s && render(s)}</QueryView>;
  return <div className="modern-page">
    <PageHero kicker="Administration" title="Website" description="Everything shoppers see around the catalog: store details, checkout status, menus, footer, information pages, the seller agreement and newsletter sign-ups.">
      {STORE_URL && <Button icon={<FiExternalLink />} href={STORE_URL} target="_blank" rel="noreferrer">View shop</Button>}
    </PageHero>
    {s?.maintenance.enabled && <Alert className="page-alert" type="error" showIcon icon={<FiTool />} message="Checkout is closed (maintenance mode)"
      description={`Customers can browse but not order.${s.maintenance.until ? ` Reopens automatically ${dateLabel(s.maintenance.until, true)}.` : " It stays closed until you turn it off."}`}
      action={<Button size="small" onClick={() => go("status")}>Manage</Button>} />}
    <Overview settings={s} go={go} />
    <Tabs className="site-tabs" activeKey={tab} onChange={(k) => go(k as Tab)} items={[
      { key: "general", label: "Store details", children: withSettings((x) => <General value={x.general} />) },
      { key: "status", label: "Checkout & announcement", children: withSettings((x) => <Status maintenance={x.maintenance} announcement={x.announcement} />) },
      { key: "navigation", label: "Header menu", children: withSettings((x) => <NavigationEditor value={x.navigation} />) },
      { key: "footer", label: "Footer", children: withSettings((x) => <FooterEditor value={x.footer} />) },
      { key: "collections", label: "Categories & collections", children: withSettings((x) => <CollectionsEditor value={x.collections} />) },
      { key: "pages", label: "Pages", children: <Pages /> },
      { key: "agreement", label: "Seller agreement", children: <SellerAgreement /> },
      { key: "newsletter", label: "Newsletter", children: <Newsletter /> },
    ]} />
  </div>;
}

/** At-a-glance state of the shop; each card opens its tab. */
function Overview({ settings: s, go }: { settings?: Settings; go: (t: Tab) => void }) {
  const pages = useQuery({ queryKey: ["cms-pages"], queryFn: siteApi.pages });
  const news = useQuery({ queryKey: ["newsletter", { page: 1, limit: 1, status: "subscribed" }], queryFn: () => siteApi.newsletter({ page: 1, limit: 1, status: "subscribed" }) });
  const agreements = useQuery({ queryKey: ["agreements"], queryFn: agreementApi.list });
  const p = pages.data ?? []; const latest = agreements.data?.[0];
  const empty = p.filter((x) => x.length < EMPTY_PAGE).length; const live = p.filter((x) => x.isPublished).length;
  const card = (t: Tab, icon: ReactNode, label: string, value: ReactNode, hint: ReactNode, tone?: "warn" | "bad" | "ok") =>
    <button type="button" className={`site-card ${tone ?? ""}`} onClick={() => go(t)}><span className="site-card-icon">{icon}</span><span><small>{label}</small><strong>{value}</strong><em title={typeof hint === "string" ? hint : undefined}>{hint}</em></span></button>;
  return <section className="site-overview" aria-label="Website status">
    {card("status", <FiShield />, "Checkout", s ? (s.maintenance.enabled ? "Closed" : "Open") : "…", s?.maintenance.enabled ? (s.maintenance.until ? `Until ${dateLabel(s.maintenance.until, true)}` : "Until you reopen it") : "Customers can order", s?.maintenance.enabled ? "bad" : "ok")}
    {card("status", <FiBell />, "Announcement bar", s ? (s.announcement.enabled && s.announcement.text ? "Shown" : "Hidden") : "…", s?.announcement.enabled && s.announcement.text ? s.announcement.text : "Nothing at the top of the shop")}
    {card("pages", <FiFileText />, "Information pages", pages.data ? `${live} live` : "…", empty ? `${empty} still empty` : `${p.length - live} drafts`, empty ? "warn" : undefined)}
    {card("agreement", <FiGlobe />, "Seller agreement", agreements.data ? (latest ? `Version ${latest.version}` : "None") : "…", latest ? `${latest.accepted} of ${latest.sellers} sellers accepted` : "Sellers aren't asked to accept terms", latest ? (latest.accepted < latest.sellers ? "warn" : "ok") : "warn")}
    {card("newsletter", <FiMail />, "Newsletter", news.data ? `${news.data.counts.subscribed} subscribed` : "…", news.data ? `${news.data.counts.last30Days} sign-up${news.data.counts.last30Days === 1 ? "" : "s"} in the last 30 days` : "")}
  </section>;
}

function useSaved() {
  const client = useQueryClient();
  return { onSuccess: () => { message.success("Saved. Shoppers see it on their next page load (within a minute)."); void client.invalidateQueries({ queryKey: ["site-settings"] }); }, onError: (e: unknown) => message.error(getAuthError(e)) };
}

const upper = (v?: string) => v?.toUpperCase().replace(/\s+/g, "");
const PHONE_RULE = { pattern: /^\+?[\d\s-]{7,20}$/, message: "Digits, spaces or dashes, optionally starting with +" };

function General({ value }: { value: GeneralSettings }) {
  const [form] = Form.useForm<GeneralSettings>();
  const save = useMutation({ mutationFn: siteApi.saveGeneral, ...useSaved() });
  useEffect(() => { form.setFieldsValue(value); }, [value, form]);
  const name = Form.useWatch("marketplaceName", form) as string | undefined; const tagline = Form.useWatch("tagline", form) as string | undefined;
  return <article className="panel" style={{ padding: 20 }}>
    <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(cleanGeneral({ ...value, ...v }))}>
      <h4 style={{ marginTop: 0 }}>Brand</h4>
      <div className="form-grid">
        <Form.Item name="marketplaceName" label="Marketplace name" extra="Shown in the header, browser tab, emails and invoices." rules={[{ required: true, whitespace: true, min: 2, max: 60 }]}><Input maxLength={60} /></Form.Item>
        <Form.Item name="tagline" label="Tagline" extra="Under the logo in the footer and in search results."><Input maxLength={120} showCount placeholder="Fresh from local sellers" /></Form.Item>
      </div>
      <div className="site-preview-line" aria-label="Preview"><strong>{name || "Your marketplace"}</strong>{tagline && <span> — {tagline}</span>}</div>
      <h4>Company (printed on invoices)</h4>
      <div className="form-grid">
        <Form.Item name="companyName" label="Registered company name"><Input maxLength={120} placeholder="Example Retail Pvt Ltd" /></Form.Item>
        <Form.Item name="companyGstin" label="Marketplace GSTIN" normalize={upper} rules={[{ pattern: /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, message: "15 characters, e.g. 29ABCDE1234F1Z5" }]}><Input maxLength={15} className="mono" placeholder="29ABCDE1234F1Z5" /></Form.Item>
      </div>
      <h4>Grievance officer</h4>
      <p className="modal-copy">Required for Indian marketplaces (Consumer Protection (E-Commerce) Rules, 2020) and shown in the shop footer. Complaints must be acknowledged within 48 hours and resolved within one month.</p>
      <div className="form-grid">
        <Form.Item name="grievanceOfficerName" label="Name" rules={[{ max: 80 }]}><Input maxLength={80} /></Form.Item>
        <Form.Item name="grievanceOfficerEmail" label="Email" rules={[{ type: "email", message: "Enter a valid email" }]}><Input inputMode="email" /></Form.Item>
        <Form.Item name="grievanceOfficerPhone" label="Phone" rules={[PHONE_RULE]}><Input inputMode="tel" maxLength={20} /></Form.Item>
      </div>
      {!value.grievanceOfficerName && <Alert className="page-alert" type="warning" showIcon message="No grievance officer yet" description="Indian e-commerce rules require their name and contact details on the shop." />}
      <p className="modal-copy">Support email, phone, WhatsApp, address and social links are on the <Link to="/contact-page">Contact page</Link> (Admins and Super Admins).</p>
      <Button type="primary" htmlType="submit" loading={save.isPending}>Save store details</Button>
    </Form>
  </article>;
}

/** Drops empty values so cleared fields disappear from the shop. */
const cleanGeneral = (v: GeneralSettings): GeneralSettings => {
  const social = Object.fromEntries(Object.entries(v.social ?? {}).filter(([, x]) => x)) as GeneralSettings["social"];
  return Object.fromEntries(Object.entries({ ...v, social }).map(([k, x]) => [k, typeof x === "string" ? x.trim() : x]).filter(([, x]) => x !== "" && x !== undefined && x !== null)) as unknown as GeneralSettings;
};

/** Quick reopen times for maintenance. */
const PRESETS: { label: string; at: () => Dayjs }[] = [
  { label: "In 1 hour", at: () => dayjs().add(1, "hour").startOf("minute") },
  { label: "In 3 hours", at: () => dayjs().add(3, "hour").startOf("minute") },
  { label: "Tomorrow 9 am", at: () => dayjs().add(1, "day").hour(9).minute(0).second(0) },
];

function Status({ maintenance, announcement }: { maintenance: MaintenanceSettings; announcement: AnnouncementSettings }) {
  const [m, setM] = useState(maintenance); const [a, setA] = useState(announcement);
  const [mKey, setMKey] = useState(maintenance); const [aKey, setAKey] = useState(announcement);
  // Pick up the saved values after a save or refetch (without an effect).
  if (mKey !== maintenance) { setMKey(maintenance); setM(maintenance); }
  if (aKey !== announcement) { setAKey(announcement); setA(announcement); }
  const saved = useSaved();
  const saveM = useMutation({ mutationFn: siteApi.saveMaintenance, ...saved });
  const saveA = useMutation({ mutationFn: siteApi.saveAnnouncement, ...saved });
  const untilPast = Boolean(m.until && dayjs(m.until).isBefore(dayjs()));
  const mChanged = JSON.stringify({ ...m, message: m.message || undefined, until: m.until || undefined }) !== JSON.stringify({ ...maintenance, message: maintenance.message || undefined, until: maintenance.until || undefined });
  const linkBad = Boolean(a.link && !SITE_PATH.test(a.link));
  const aChanged = JSON.stringify(a) !== JSON.stringify(announcement);
  const submitM = () => {
    if (m.enabled && untilPast) { message.warning("The reopen time is in the past. Pick a later time or clear it."); return; }
    const body = { enabled: m.enabled, message: m.message?.trim() || undefined, until: m.until || undefined };
    if (m.enabled && !maintenance.enabled) Modal.confirm({ title: "Close checkout now?", content: "Shoppers can still browse but no one can place an order until you reopen it" + (m.until ? ` or until ${dateLabel(m.until, true)}.` : "."), okText: "Close checkout", okButtonProps: { danger: true }, onOk: () => saveM.mutateAsync(body) });
    else saveM.mutate(body);
  };
  return <div className="dashboard-grid site-status-grid">
    <article className="panel" style={{ padding: 20 }}>
      <div className="panel-heading"><div><span>Checkout</span><h3><FiTool /> Maintenance mode</h3></div><Tag color={maintenance.enabled ? "red" : "green"}>{maintenance.enabled ? "Closed now" : "Open now"}</Tag></div>
      <p className="modal-copy">Shoppers can still browse, but checkout is closed and a banner explains why. Staff and sellers keep full access to this panel. Use it for stock-taking, price changes or system work.</p>
      <Space orientation="vertical" style={{ width: "100%" }}>
        <Space><Switch checked={m.enabled} onChange={(enabled) => setM({ ...m, enabled })} /><strong>{m.enabled ? "Close checkout" : "Keep the shop open"}</strong></Space>
        <Input.TextArea rows={2} maxLength={300} showCount value={m.message} onChange={(e) => setM({ ...m, message: e.target.value })} placeholder="We're updating prices. Orders reopen at 6 pm." disabled={!m.enabled} />
        <Space wrap>
          <span>Reopen automatically</span>
          <DatePicker showTime value={m.until ? dayjs(m.until) : null} onChange={(d) => setM({ ...m, until: d ? d.toISOString() : undefined })} disabledDate={(d) => d.isBefore(dayjs().startOf("day"))} disabled={!m.enabled} placeholder="Never (reopen by hand)" />
          {PRESETS.map((p) => <Button key={p.label} size="small" disabled={!m.enabled} onClick={() => setM({ ...m, until: p.at().toISOString() })}>{p.label}</Button>)}
        </Space>
        {m.enabled && untilPast && <Alert type="warning" showIcon message="That time has passed: checkout would reopen at once." />}
        {m.enabled && <div className="site-preview-banner maintenance" aria-label="Preview of the shop banner"><FiAlertTriangle /> {m.message?.trim() || "We're doing some maintenance. You can browse, but ordering is paused for a little while."}{m.until && !untilPast ? ` Back ${dateLabel(m.until, true)}.` : ""}</div>}
        <Button type={m.enabled ? "primary" : "default"} danger={m.enabled && !maintenance.enabled} disabled={!mChanged} loading={saveM.isPending} onClick={submitM}>{mChanged ? (m.enabled && !maintenance.enabled ? "Close checkout" : !m.enabled && maintenance.enabled ? "Reopen checkout" : "Save") : "Saved"}</Button>
      </Space>
    </article>
    <article className="panel" style={{ padding: 20 }}>
      <div className="panel-heading"><div><span>Top of every page</span><h3><FiBell /> Announcement bar</h3></div><Tag color={announcement.enabled && announcement.text ? "blue" : "default"}>{announcement.enabled && announcement.text ? "Shown" : "Hidden"}</Tag></div>
      <p className="modal-copy">A thin strip above the header: offers, delivery changes, festival timings.</p>
      <Space orientation="vertical" style={{ width: "100%" }}>
        <Space><Switch checked={a.enabled} onChange={(enabled) => setA({ ...a, enabled })} /><strong>{a.enabled ? "Show it" : "Hide it"}</strong></Space>
        <Input maxLength={140} showCount value={a.text} onChange={(e) => setA({ ...a, text: e.target.value })} placeholder="Free delivery above ₹499 this week" />
        <Input maxLength={200} value={a.link} status={linkBad ? "error" : undefined} onChange={(e) => setA({ ...a, link: e.target.value.trim() })} placeholder="Link on this site, e.g. /explore?offer=1 (optional)" />
        {linkBad && <small className="field-error">Use a path on this site that starts with /, e.g. /explore</small>}
        {a.enabled && !a.text?.trim() && <small className="modal-copy">Add some text: an empty bar is not shown.</small>}
        {a.text?.trim() && <div className={`site-preview-banner ${a.enabled ? "" : "off"}`} aria-label="Preview of the announcement bar">{a.text}{a.link && <u> Shop now →</u>}</div>}
        <Button type="primary" disabled={!aChanged || linkBad} loading={saveA.isPending} onClick={() => saveA.mutate({ enabled: a.enabled, text: a.text?.trim() || undefined, link: a.link || undefined })}>{aChanged ? "Save announcement" : "Saved"}</Button>
      </Space>
    </article>
  </div>;
}

function Pages() {
  const client = useQueryClient(); const canDelete = useCan("settings.manage");
  const q = useQuery({ queryKey: ["cms-pages"], queryFn: siteApi.pages });
  const [editing, setEditing] = useState<Partial<CmsPage> | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [search, setSearch] = useState(""); const [filter, setFilter] = useState("all");
  const refresh = () => client.invalidateQueries({ queryKey: ["cms-pages"] });
  const remove = useMutation({ mutationFn: siteApi.deletePage, onSuccess: () => { message.success("Page deleted"); void refresh(); }, onError: (e) => message.error(getAuthError(e)) });
  const patch = useMutation({ mutationFn: ({ id, ...d }: { id: string; isPublished?: boolean; showInFooter?: boolean }) => siteApi.updatePage(id, d), onSuccess: () => refresh(), onError: (e) => message.error(getAuthError(e)) });
  const open = async (id: string) => { setOpening(id); try { setEditing(await siteApi.page(id)); } catch (e) { message.error(getAuthError(e)); } finally { setOpening(null); } };
  const all = q.data ?? []; const empty = all.filter((p) => p.length < EMPTY_PAGE); const drafts = all.filter((p) => !p.isPublished && p.length >= EMPTY_PAGE);
  const rows = all.filter((p) => (filter === "live" ? p.isPublished : filter === "draft" ? !p.isPublished : filter === "empty" ? p.length < EMPTY_PAGE : true))
    .filter((p) => !search.trim() || `${p.title} ${p.slug}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap">
      <Input.Search allowClear placeholder="Search pages" style={{ maxWidth: 240 }} onChange={(e) => setSearch(e.target.value)} />
      <Segmented value={filter} onChange={(v) => setFilter(String(v))} options={[{ value: "all", label: `All (${all.length})` }, { value: "live", label: "Live" }, { value: "draft", label: "Drafts" }, { value: "empty", label: `Empty (${empty.length})` }]} />
      <Button type="primary" icon={<FiPlus />} onClick={() => setEditing({ title: "", slug: "", body: "", isPublished: false, showInFooter: true, position: all.length })}>New page</Button>
    </div>
    {empty.length > 0 && <Alert className="catalog-explainer" type="warning" showIcon message={`${empty.length} page${empty.length === 1 ? " is" : "s are"} still empty: ${empty.map((p) => p.title).join(", ")}`} description="Write them, then publish. Footer links to unpublished pages are hidden from shoppers." />}
    {drafts.length > 0 && <Alert className="catalog-explainer" type="info" showIcon message={`${drafts.length} written page${drafts.length === 1 ? " is" : "s are"} not published yet`} description="Policy pages (privacy, terms, returns, shipping, sellers) are legal documents. The starting texts contain [bracketed] placeholders: fill them in and have them reviewed for your business before publishing." />}
    <QueryView query={q} label="pages">
      <Table rowKey="id" dataSource={rows} pagination={false} scroll={{ x: 760 }} locale={{ emptyText: <Empty description={all.length ? "No pages match" : "No pages"} /> }} columns={[
        { title: "Page", render: (_: unknown, p: CmsPageRow) => <span><strong>{p.title}</strong><br /><small className="modal-copy">/pages/{p.slug}</small></span> },
        { title: "Content", render: (_: unknown, p: CmsPageRow) => (p.length < EMPTY_PAGE ? <Tag color="orange">Empty</Tag> : `≈ ${Math.max(1, Math.round(p.length / 6)).toLocaleString("en-IN")} words`) },
        { title: "Search", render: (_: unknown, p: CmsPageRow) => (p.seoDescription ? <Tag color="green">Described</Tag> : <Tooltip title="Add a search description so Google shows a useful snippet"><Tag>Missing</Tag></Tooltip>) },
        { title: "In footer", render: (_: unknown, p: CmsPageRow) => <Switch size="small" checked={p.showInFooter} onChange={() => patch.mutate({ id: p.id, showInFooter: !p.showInFooter })} /> },
        { title: "Published", render: (_: unknown, p: CmsPageRow) => <Tooltip title={!p.isPublished && p.length < EMPTY_PAGE ? "Write the content first" : undefined}><Switch size="small" checked={p.isPublished} disabled={!p.isPublished && p.length < EMPTY_PAGE} onChange={() => patch.mutate({ id: p.id, isPublished: !p.isPublished })} /></Tooltip> },
        { title: "Updated", render: (_: unknown, p: CmsPageRow) => dateLabel(p.updatedAt) },
        { title: "", render: (_: unknown, p: CmsPageRow) => <Space>
          <Button size="small" icon={<FiEdit2 />} loading={opening === p.id} onClick={() => void open(p.id)}>Edit</Button>
          {p.isPublished && STORE_URL && <Tooltip title="Open on the shop"><Button size="small" aria-label={`Open ${p.title} on the shop`} icon={<FiExternalLink />} href={`${STORE_URL}/pages/${p.slug}`} target="_blank" rel="noreferrer" /></Tooltip>}
          {canDelete && <Button size="small" danger aria-label={`Delete ${p.title}`} icon={<FiTrash2 />} onClick={() => Modal.confirm({ title: `Delete "${p.title}"?`, content: p.isPublished ? "It is live: links to it from the footer and elsewhere will stop working." : undefined, okButtonProps: { danger: true }, okText: "Delete", onOk: () => remove.mutateAsync(p.id) })} />}
        </Space> },
      ]} />
    </QueryView>
    <PageEditor value={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void refresh(); }} />
  </article>;
}

/** HTML shown in a sandboxed frame: no scripts run, links can't navigate the panel. */
function HtmlPreview({ html, title }: { html: string; title?: string }) {
  const doc = `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>body{font:15px/1.65 system-ui,sans-serif;color:#1e293b;max-width:720px;margin:24px auto;padding:0 20px}h1{font-size:28px}h2{font-size:21px;margin-top:28px}h3{font-size:17px}img{max-width:100%;height:auto}a{color:#ea580c}table{border-collapse:collapse}td,th{border:1px solid #e2e8f0;padding:6px 10px}</style></head><body>${title ? `<h1>${title.replace(/[<>&]/g, "")}</h1>` : ""}${html || "<p style='color:#94a3b8'>Nothing written yet.</p>"}</body></html>`;
  return <iframe className="html-preview" title="Preview" sandbox="" srcDoc={doc} />;
}

function PageEditor({ value, onClose, onSaved }: { value: Partial<CmsPage> | null; onClose: () => void; onSaved: () => void }) {
  const [form] = Form.useForm<CmsPage>(); const [view, setView] = useState("write");
  useEffect(() => { if (value) { form.setFieldsValue(value as CmsPage); setView("write"); } }, [value, form]);
  const body = (Form.useWatch("body", form) as string | undefined) ?? ""; const title = Form.useWatch("title", form) as string | undefined;
  const slug = Form.useWatch("slug", form) as string | undefined; const seoTitle = Form.useWatch("seoTitle", form) as string | undefined; const seoDescription = Form.useWatch("seoDescription", form) as string | undefined;
  const slugChanged = Boolean(value?.id && value.isPublished && slug && slug !== value.slug);
  const save = useMutation({
    mutationFn: (v: CmsPage) => {
      const data = { title: v.title.trim(), slug: v.slug, body: v.body ?? "", seoTitle: v.seoTitle?.trim() || undefined, seoDescription: v.seoDescription?.trim() || undefined, isPublished: Boolean(v.isPublished), showInFooter: Boolean(v.showInFooter), position: v.position ?? 0 };
      return value?.id ? siteApi.updatePage(value.id, data) : siteApi.createPage(data);
    },
    onSuccess: () => { message.success("Page saved"); onSaved(); }, onError: (e) => message.error(getAuthError(e)),
  });
  return <Drawer size={900} open={Boolean(value)} onClose={onClose} title={value?.id ? `Edit: ${value.title}` : "New page"} extra={<Button type="primary" loading={save.isPending} onClick={() => form.submit()}>Save</Button>} destroyOnHidden>
    <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
      <div className="form-grid">
        <Form.Item name="title" label="Title" rules={[{ required: true, whitespace: true, min: 2, max: 120 }]}><Input maxLength={120} onChange={(e) => { if (!value?.id) form.setFieldValue("slug", e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80)); }} /></Form.Item>
        <Form.Item name="slug" label="Address" rules={[{ required: true, pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/, message: "Lowercase letters, numbers and dashes" }]}><Input addonBefore="/pages/" maxLength={80} /></Form.Item>
      </div>
      {slugChanged && <Alert className="page-alert" type="warning" showIcon message="Changing the address of a live page" description={`Links to /pages/${value!.slug} (bookmarks, search results, emails) will stop working.`} />}
      <Space style={{ width: "100%", justifyContent: "space-between", marginBottom: 8 }} wrap>
        <Segmented value={view} onChange={(v) => setView(String(v))} options={[{ value: "write", label: "Write (HTML)" }, { value: "preview", label: "Preview" }, { value: "split", label: "Side by side" }]} />
        <small className="modal-copy">{body.length < EMPTY_PAGE ? "Too short to publish yet" : `≈ ${Math.round(body.length / 6).toLocaleString("en-IN")} words`}</small>
      </Space>
      <div className={view === "split" ? "page-editor-split" : undefined}>
        <Form.Item name="body" style={view === "preview" ? { display: "none" } : undefined} extra="Headings, paragraphs, lists, links, tables and images. Scripts and styles are removed when saved."><Input.TextArea rows={view === "split" ? 22 : 18} className="mono" placeholder={"<h2>Who we are</h2>\n<p>…</p>"} /></Form.Item>
        {view !== "write" && <HtmlPreview html={body} title={title} />}
      </div>
      <h4>Search engines</h4>
      <div className="form-grid">
        <Form.Item name="seoTitle" label="Search title" extra="Empty: the page title."><Input maxLength={70} showCount /></Form.Item>
        <Form.Item name="seoDescription" label="Search description"><Input.TextArea maxLength={170} showCount rows={2} /></Form.Item>
      </div>
      <div className="serp-preview" aria-label="Search result preview"><small>{(STORE_URL || "https://your-shop").replace(/^https?:\/\//, "")} › pages › {slug || "…"}</small><strong>{seoTitle || title || "Page title"}</strong><span>{seoDescription || "Add a search description: one or two sentences about this page."}</span></div>
      <h4>Visibility</h4>
      <div className="form-grid">
        <Form.Item name="isPublished" label="Published" valuePropName="checked" extra="Drafts are only visible here." rules={[({ getFieldValue }) => ({ validator: async (_, on) => { if (on && (getFieldValue("body") ?? "").length < EMPTY_PAGE) throw new Error("Write the content before publishing"); } })]} dependencies={["body"]}><Switch /></Form.Item>
        <Form.Item name="showInFooter" label="Link in footer" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item name="position" label="Footer order" extra="Lower comes first."><InputNumber min={0} max={1000} /></Form.Item>
      </div>
    </Form>
  </Drawer>;
}

function Newsletter() {
  const [status, setStatus] = useState("subscribed"); const [page, setPage] = useState(1); const [search, setSearch] = useState("");
  const params = { page, limit: 25, status: status === "all" ? undefined : status, ...(search ? { search } : {}) };
  const q = useQuery({ queryKey: ["newsletter", params], queryFn: () => siteApi.newsletter(params), placeholderData: (o) => o });
  const c = q.data?.counts;
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap">
      <Input.Search allowClear placeholder="Search email" style={{ maxWidth: 240 }} onSearch={(v) => { setSearch(v.trim()); setPage(1); }} />
      <Segmented value={status} onChange={(v) => { setStatus(String(v)); setPage(1); }} options={[{ value: "subscribed", label: `Subscribed (${c?.subscribed ?? 0})` }, { value: "unsubscribed", label: `Unsubscribed (${c?.unsubscribed ?? 0})` }, { value: "all", label: "All" }]} />
      <Button icon={<FiDownload />} href={reportsApi.url(false, "newsletter", { from: "2020-01-01T00:00:00.000Z" })}>Export CSV</Button>
    </div>
    <Alert className="catalog-explainer" type="info" showIcon message={`${c?.last30Days ?? 0} new sign-ups in the last 30 days`} description="Only email people who are subscribed, and include an unsubscribe link in every campaign." />
    <QueryView query={q} label="subscribers">
      <Table rowKey="id" dataSource={q.data?.items ?? []} loading={q.isFetching} locale={{ emptyText: <Empty description={search ? "No subscriber matches" : "No subscribers yet"} /> }}
        pagination={{ current: page, pageSize: 25, total: q.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
          { title: "Email", dataIndex: "email" },
          { title: "Signed up from", render: (_: unknown, s: Subscriber) => ({ footer: "Footer", checkout: "Checkout", popup: "Pop-up" } as Record<string, string>)[s.source] ?? s.source },
          { title: "Status", render: (_: unknown, s: Subscriber) => <Tag color={s.status === "subscribed" ? "green" : "default"}>{s.status === "subscribed" ? "Subscribed" : "Unsubscribed"}</Tag> },
          { title: "Since", render: (_: unknown, s: Subscriber) => dateLabel(s.createdAt) },
          { title: "Left", render: (_: unknown, s: Subscriber) => (s.unsubscribedAt ? dateLabel(s.unsubscribedAt) : "—") },
        ]} />
    </QueryView>
  </article>;
}

type AgreementRow = Awaited<ReturnType<typeof agreementApi.list>>[number];

/** Versioned seller agreement: publishing a new version asks every store owner to accept it again. */
function SellerAgreement() {
  const client = useQueryClient();
  const list = useQuery({ queryKey: ["agreements"], queryFn: agreementApi.list });
  const [editing, setEditing] = useState<{ title: string; body: string; summary: string; from?: number } | null>(null);
  const [view, setView] = useState("write"); const [loading, setLoading] = useState(false);
  const [reading, setReading] = useState(false); const [current, setCurrent] = useState<{ title: string; body: string; version: number } | null>(null);
  const readCurrent = async () => { setReading(true); try { const c = await agreementApi.current(); setCurrent({ title: c.title, body: c.body, version: c.version }); } catch (e) { message.error(getAuthError(e)); } finally { setReading(false); } };
  const publish = useMutation({
    mutationFn: () => agreementApi.publish({ title: editing!.title.trim(), body: editing!.body, summary: editing!.summary.trim() || undefined }),
    onSuccess: (r) => { message.success(`Version ${r.version} published; sellers will be asked to accept it`); setEditing(null); void client.invalidateQueries({ queryKey: ["agreements"] }); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const startFromLatest = async () => {
    setLoading(true);
    const current = await agreementApi.current().catch(() => null);
    setLoading(false); setView("write");
    setEditing({ title: current?.title || "Seller agreement", body: current?.body ?? "", summary: "", from: current?.version });
  };
  const ready = editing && editing.title.trim().length >= 3 && editing.body.length >= 50;
  const latest = list.data?.[0];
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap">
      <Button type="primary" icon={<FiPlus />} loading={loading} onClick={() => void startFromLatest()}>{latest ? "Publish new version" : "Publish the first version"}</Button>
      {latest && <Button icon={<FiFileText />} loading={reading} onClick={() => void readCurrent()}>Read current version</Button>}
    </div>
    <Alert className="catalog-explainer" type="info" showIcon message="Every store owner must accept the latest version" description="Sellers see the agreement in a dialog the next time they open Seller Hub; acceptance is stored with date, time and IP address. Past versions are kept unchanged for your records." />
    <QueryView query={list} label="agreements">
      <Table rowKey="id" dataSource={list.data ?? []} pagination={false} locale={{ emptyText: <Empty description="No seller agreement published yet" /> }} columns={[
        { title: "Version", width: 110, render: (_: unknown, a: AgreementRow) => <span>v{a.version} {a.id === latest?.id && <Tag color="green">Current</Tag>}</span> },
        { title: "Title", render: (_: unknown, a: AgreementRow) => <span><strong>{a.title}</strong>{a.summary && <><br /><small className="modal-copy">{a.summary}</small></>}</span> },
        { title: "Published", render: (_: unknown, a: AgreementRow) => dateLabel(a.publishedAt) },
        { title: "Accepted by", render: (_: unknown, a: AgreementRow) => { const pct = a.sellers ? Math.round((a.accepted / a.sellers) * 100) : 0; return <span>{a.accepted} of {a.sellers} active sellers {a.id === latest?.id && a.sellers > 0 && <Tag color={pct === 100 ? "green" : "orange"}>{pct}%</Tag>}</span>; } },
      ]} />
    </QueryView>
    <Drawer size={900} open={Boolean(current)} onClose={() => setCurrent(null)} title={current ? `v${current.version}: ${current.title}` : ""}>{current && <HtmlPreview html={current.body} />}</Drawer>
    <Drawer size={900} open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.from ? `New version (from v${editing.from})` : "First seller agreement"} extra={<Button type="primary" disabled={!ready} loading={publish.isPending} onClick={() => Modal.confirm({ title: "Publish and ask every seller to accept?", content: "Sellers must accept it before they can keep working in Seller Hub. This version can't be edited afterwards.", okText: "Publish", onOk: () => publish.mutateAsync() })}>Publish</Button>} destroyOnHidden>
      {editing && <Space orientation="vertical" style={{ width: "100%" }}>
        <Input value={editing.title} maxLength={120} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="Title" />
        <Input.TextArea rows={2} maxLength={500} showCount value={editing.summary} onChange={(e) => setEditing({ ...editing, summary: e.target.value })} placeholder="What changed in this version (shown to sellers)" />
        <Segmented value={view} onChange={(v) => setView(String(v))} options={[{ value: "write", label: "Write (HTML)" }, { value: "preview", label: "Preview" }, { value: "split", label: "Side by side" }]} />
        <div className={view === "split" ? "page-editor-split" : undefined}>
          {view !== "preview" && <Input.TextArea rows={22} value={editing.body} onChange={(e) => setEditing({ ...editing, body: e.target.value })} className="mono" placeholder="<h2>1. Listing rules</h2><p>…</p>" />}
          {view !== "write" && <HtmlPreview html={editing.body} title={editing.title} />}
        </div>
        <small className="modal-copy">{editing.body.length < 50 ? "Write at least a few sentences. " : ""}HTML: headings, paragraphs, lists and links. Have the text reviewed by your lawyer before publishing.</small>
      </Space>}
    </Drawer>
  </article>;
}

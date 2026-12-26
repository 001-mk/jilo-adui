import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Empty, Form, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Space, Switch, Tag, Tooltip, message } from "../../ui";
import dayjs, { type Dayjs } from "dayjs";
import { FiAlertTriangle, FiArrowDown, FiArrowUp, FiCalendar, FiCopy, FiEdit2, FiExternalLink, FiEye, FiEyeOff, FiImage, FiPlus, FiSearch, FiTrash2 } from "react-icons/fi";
import { adminApi, dateLabel, type Banner } from "../../api/admin";
import { siteApi, type BannerSection, type BannerShape } from "../../api/operations";
import HomepageSections from "./HomepageSections";
import { isLiveNow, LAYOUT_LABELS, orderSections, placementFor, SHAPE_LABELS, SHAPE_RATIO, SHAPE_SIZES, SLOT_LABELS } from "./sectionConfig";
import { getAuthError } from "../../api/auth";
import { ImageInput, PageHero, QueryView } from "../../components/ui";
import { useCan } from "../../components/roles";
import { PROJECT } from "../../config/project";

type FormValues = Pick<Banner, "title" | "imageUrl" | "placement" | "position" | "isActive"> & { subtitle?: string; ctaLabel?: string; linkUrl?: string; period?: [Dayjs | null, Dayjs | null] | null };
type StatusKey = "live" | "blocked" | "scheduled" | "expired" | "disabled";
type Status = { key: StatusKey; label: string; why?: string };
type Filter = "all" | StatusKey;

const STATUS_CLASS: Record<StatusKey, string> = { live: "on", blocked: "warn", scheduled: "info", expired: "off", disabled: "off" };
/** Site paths open on the shop when its URL is configured. */
const linkHref = (url: string) => (url.startsWith("/") ? (PROJECT.storefrontUrl ? PROJECT.storefrontUrl + url : undefined) : url);
const byPosition = (a: Banner, b: Banner) => a.position - b.position || a.createdAt.localeCompare(b.createdAt);

/** What a placement looks like on the shop: used for the group header, the image hint and the preview. */
type Target = { label: string; detail: string; shape: BannerShape; showText: boolean; section?: BannerSection; known: boolean; hint?: string };

export default function Banners() {
  const client = useQueryClient(); const canManage = useCan("content.manage");
  const [form] = Form.useForm<FormValues>(); const [editing, setEditing] = useState<Banner | "new" | null>(null);
  const [tab, setTab] = useState<"banners" | "sections">("banners"); const [sectionsDirty, setSectionsDirty] = useState(false);
  const [search, setSearch] = useState(""); const [filter, setFilter] = useState<Filter>("all"); const [onlyPlacement, setOnlyPlacement] = useState<string | undefined>();

  const site = useQuery({ queryKey: ["site-settings"], queryFn: siteApi.get });
  const query = useQuery({ queryKey: ["banners"], queryFn: adminApi.banners.list });
  const sections = useMemo(() => site.data?.homepage?.sections ?? [], [site.data]);
  const banners = useMemo(() => query.data ?? [], [query.data]);
  const now = Date.now();

  const target = useCallback((placement: string): Target => {
    if (placement === "home") return { label: "Main slider (top of homepage)", detail: "Full-width slider · text is drawn on the image only when a subtitle or button text is set", shape: "wide", showText: false, known: true, hint: "; phones show a short strip, so keep the key content in the middle" };
    const s = sections.find((x) => placementFor(x) === placement);
    if (s) return { label: s.title || `${LAYOUT_LABELS[s.layout].label} section`, detail: `${LAYOUT_LABELS[s.layout].label} · ${s.columns} across · ${SHAPE_LABELS[s.shape]} · ${SLOT_LABELS[s.slot]}`, shape: s.shape, showText: s.showText || s.layout === "list", section: s, known: true };
    return { label: placement, detail: "Not a placement the shop shows", shape: "wide", showText: false, known: false };
  }, [sections]);

  // Mirrors what the shop does, so a banner that is switched on but not on the site says why.
  const heroTaken = sections.some((s) => s.isActive && s.slot === "hero" && banners.some((b) => b.placement === placementFor(s) && isLiveNow(b, now)));
  const statusOf = (b: Banner): Status => {
    if (!b.isActive) return { key: "disabled", label: "Off", why: "Switched off." };
    if (b.startsAt && new Date(b.startsAt).getTime() > now) return { key: "scheduled", label: "Scheduled", why: `Starts ${dateLabel(b.startsAt)}.` };
    if (b.endsAt && new Date(b.endsAt).getTime() < now) return { key: "expired", label: "Expired", why: `Ended ${dateLabel(b.endsAt)}. Clear or move the end date to show it again.` };
    if (b.placement === "home") return heroTaken ? { key: "blocked", label: "Not shown", why: "A hero section with live banners replaces the main slider." } : { key: "live", label: "Live" };
    const s = target(b.placement).section;
    if (b.placement.startsWith("home-") && !s) return { key: "blocked", label: "Not shown", why: "Its homepage section was deleted. Move it to another placement." };
    if (!s) return { key: "blocked", label: "Not shown", why: `The shop has no "${b.placement}" placement. Move it to the main slider or a homepage section.` };
    if (!s.isActive) return { key: "blocked", label: "Not shown", why: "Its homepage section is hidden (Homepage sections tab)." };
    return { key: "live", label: "Live" };
  };
  const statuses = new Map(banners.map((b) => [b.id, statusOf(b)]));
  const counts = banners.reduce((acc, b) => { acc[statuses.get(b.id)!.key] += 1; return acc; }, { live: 0, blocked: 0, scheduled: 0, expired: 0, disabled: 0 } as Record<StatusKey, number>);

  // Groups in the order they appear on the homepage; placements the shop doesn't know go last.
  const placementOrder = [...new Set(["home", ...orderSections(sections).map(({ s }) => placementFor(s)), ...[...banners.map((b) => b.placement)].sort()])];
  const term = search.trim().toLowerCase();
  const matches = (b: Banner) => (filter === "all" || statuses.get(b.id)!.key === filter) && (!onlyPlacement || b.placement === onlyPlacement)
    && (!term || [b.title, b.subtitle, b.ctaLabel, b.linkUrl, b.placement, target(b.placement).label].some((v) => v?.toLowerCase().includes(term)));
  const unfiltered = filter === "all" && !term;
  const groups = placementOrder.filter((p) => !onlyPlacement || p === onlyPlacement).map((p) => {
    const all = banners.filter((b) => b.placement === p).sort(byPosition);
    return { placement: p, all, shown: all.filter(matches) };
  // Empty known placements stay visible (with an "add" button) unless the list is being filtered.
  }).filter((g) => g.shown.length || (unfiltered && target(g.placement).known && (g.placement === "home" || target(g.placement).section?.isActive)));
  const shownCount = groups.reduce((n, g) => n + g.shown.length, 0);

  const refresh = () => client.invalidateQueries({ queryKey: ["banners"] }); const onError = (e: unknown) => message.error(getAuthError(e));
  const nextPosition = (placement: string) => Math.max(0, ...banners.filter((x) => x.placement === placement).map((x) => x.position)) + 1;
  const save = useMutation({
    mutationFn: ({ period, linkUrl, subtitle, ctaLabel, ...v }: FormValues) => {
      const data = { ...v, title: v.title.trim(), linkUrl: linkUrl?.trim() || null, subtitle: subtitle?.trim() ?? "", ctaLabel: ctaLabel?.trim() ?? "", startsAt: period?.[0]?.toISOString() ?? null, endsAt: period?.[1]?.toISOString() ?? null };
      return editing && editing !== "new" ? adminApi.banners.update(editing.id, data) : adminApi.banners.create(data);
    },
    onSuccess: () => { message.success("Banner saved. The shop updates within a minute."); setEditing(null); refresh(); }, onError,
  });
  const toggle = useMutation({ mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => adminApi.banners.update(id, { isActive }), onSuccess: refresh, onError });
  const remove = useMutation({ mutationFn: adminApi.banners.remove, onSuccess: () => { message.success("Banner deleted"); refresh(); }, onError });
  const duplicate = useMutation({
    mutationFn: (b: Banner) => adminApi.banners.create({ title: `${b.title} (copy)`.slice(0, 120), imageUrl: b.imageUrl, subtitle: b.subtitle ?? "", ctaLabel: b.ctaLabel ?? "", linkUrl: b.linkUrl, placement: b.placement, position: nextPosition(b.placement), isActive: false, startsAt: b.startsAt, endsAt: b.endsAt }),
    onSuccess: () => { message.success("Copy created. It stays off until you switch it on."); refresh(); }, onError,
  });
  // Renumbers the group 1..n in the new order, touching only banners whose position changes.
  const reorder = useMutation({
    mutationFn: (list: Banner[]) => Promise.all(list.map((b, i) => (b.position === i + 1 ? null : adminApi.banners.update(b.id, { position: i + 1 }))).filter(Boolean)),
    onSuccess: refresh, onError: (e) => { onError(e); refresh(); },
  });
  const move = (list: Banner[], i: number, by: -1 | 1) => { const next = [...list]; [next[i], next[i + by]] = [next[i + by], next[i]]; reorder.mutate(next); };

  const open = (b: Banner | "new", placement = onlyPlacement ?? "home") => {
    setEditing(b);
    form.setFieldsValue(b === "new"
      ? { title: "", subtitle: "", ctaLabel: "", imageUrl: "", linkUrl: "", placement, position: nextPosition(placement), isActive: true, period: undefined }
      : { ...b, subtitle: b.subtitle ?? "", ctaLabel: b.ctaLabel ?? "", linkUrl: b.linkUrl ?? "", period: b.startsAt || b.endsAt ? ([b.startsAt ? dayjs(b.startsAt) : null, b.endsAt ? dayjs(b.endsAt) : null] as [Dayjs | null, Dayjs | null]) : undefined });
  };

  // Live values for the preview in the form.
  const w = { title: Form.useWatch("title", form) as string | undefined, subtitle: Form.useWatch("subtitle", form) as string | undefined, ctaLabel: Form.useWatch("ctaLabel", form) as string | undefined, imageUrl: Form.useWatch("imageUrl", form) as string | undefined, linkUrl: Form.useWatch("linkUrl", form) as string | undefined, placement: Form.useWatch("placement", form) as string | undefined };
  const baseTarget = target(w.placement || "home");
  // The main slider draws text only for banners with a subtitle or button text (older banners carry text in the image).
  const formTarget = w.placement === "home" || !w.placement ? { ...baseTarget, showText: Boolean(w.subtitle?.trim() || w.ctaLabel?.trim()) } : baseTarget;
  const mainSlider = (w.placement || "home") === "home";
  const placementOptions = [
    { label: "Homepage", options: [{ value: "home", label: "Main slider (top of homepage)" }] },
    ...(sections.length ? [{ label: "Homepage sections", options: orderSections(sections).map(({ s }) => ({ value: placementFor(s), label: `${target(placementFor(s)).label}${s.isActive ? "" : " (hidden)"} · ${SLOT_LABELS[s.slot]}` })) }] : []),
    ...(() => { const other = placementOrder.filter((p) => !target(p).known); return other.length ? [{ label: "Not shown on the shop", options: other.map((p) => ({ value: p, label: p })) }] : []; })(),
  ];

  const summary: { key: StatusKey; icon: ReactNode; label: string; hint: string; attention?: boolean }[] = [
    { key: "live", icon: <FiEye />, label: "Live on the shop", hint: `${banners.length} banner${banners.length === 1 ? "" : "s"} in total` },
    { key: "blocked", icon: <FiAlertTriangle />, label: "Needs attention", hint: "On, but the shop doesn't show it", attention: counts.blocked > 0 },
    { key: "scheduled", icon: <FiCalendar />, label: "Scheduled", hint: "Start in the future" },
    { key: "expired", icon: <FiEyeOff />, label: "Expired", hint: "Past their end date" },
  ];

  return <div className="modern-page content-page banner-page">
    <PageHero kicker="Storefront" title="Banners" description="Promo images on the shop homepage. Banners are grouped by where they show, in the order shoppers see them. Schedule campaigns with start and end dates.">
      {PROJECT.storefrontUrl && <Button icon={<FiExternalLink />} href={`${PROJECT.storefrontUrl}/`} target="_blank">View homepage</Button>}
      {canManage && <Button type="primary" icon={<FiPlus />} onClick={() => open("new")}>New banner</Button>}
    </PageHero>
    <div className="table-toolbar wrap"><Segmented value={tab} onChange={(v) => setTab(v as typeof tab)} options={[{ value: "banners", label: `Banners${banners.length ? ` (${banners.length})` : ""}` }, { value: "sections", label: `Homepage sections${sections.length ? ` (${sections.length})` : ""}${sectionsDirty ? " •" : ""}` }]} /></div>

    {/* Kept mounted so unsaved section changes survive switching tabs. */}
    <div hidden={tab !== "sections"}><HomepageSections banners={banners} canManage={canManage} onAddBanner={(placement) => open("new", placement)} onDirtyChange={setSectionsDirty} /></div>

    {tab === "banners" && <>
      <section className="catalog-summary-grid banner-summary">{summary.map((c) => (
        <article key={c.key} role="button" tabIndex={0} aria-pressed={filter === c.key} className={`${c.attention ? "attention" : ""} ${filter === c.key ? "is-selected" : ""}`}
          onClick={() => setFilter(filter === c.key ? "all" : c.key)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setFilter(filter === c.key ? "all" : c.key); } }}>
          <span>{c.icon}</span><div><small>{c.label}</small><strong>{counts[c.key]}</strong><em>{c.hint}</em></div>
        </article>))}
      </section>
      <div className="content-filterbar">
        <Input prefix={<FiSearch />} placeholder="Search title, link or section…" value={search} onChange={(e) => setSearch(e.target.value)} allowClear />
        <Select style={{ minWidth: 220 }} allowClear placeholder="All placements" value={onlyPlacement} onChange={(v) => setOnlyPlacement((v as string) || undefined)} options={placementOptions} />
        <Segmented value={filter} onChange={(v) => setFilter(v as Filter)} options={[{ value: "all", label: "All" }, { value: "live", label: "Live" }, { value: "blocked", label: "Not shown" }, { value: "scheduled", label: "Scheduled" }, { value: "expired", label: "Expired" }, { value: "disabled", label: `Off${counts.disabled ? ` (${counts.disabled})` : ""}` }]} />
      </div>
      {heroTaken && banners.some((b) => b.placement === "home" && b.isActive) && <Alert className="page-alert" type="info" showIcon message="The main slider is replaced by a hero section" description="A homepage section placed at the top has live banners, so the shop shows it instead of the main slider. Hide that section to bring the main slider back." />}
      <QueryView query={query} label="banners">
        {!shownCount && !groups.length ? <article className="panel"><Empty description={banners.length ? "No banners match these filters" : "No banners yet"}>{canManage && !banners.length && <Button type="primary" icon={<FiPlus />} onClick={() => open("new")}>Add your first banner</Button>}</Empty></article>
          : <div className="banner-groups">{groups.map((g) => {
            const t = target(g.placement); const reorderable = canManage && unfiltered && g.shown.length > 1;
            return <section key={g.placement} className="panel banner-group">
              <header className="banner-group-head">
                <div><h3>{t.label} <Tag>{g.all.length}</Tag>{t.section && !t.section.isActive && <Tag color="warning">Section hidden</Tag>}{!t.known && <Tag color="error">Not on the shop</Tag>}</h3><small>{t.detail} · upload ≈ {SHAPE_SIZES[t.shape]}</small></div>
                {canManage && t.known && <Button size="small" icon={<FiPlus />} onClick={() => open("new", g.placement)}>Add banner</Button>}
              </header>
              {!g.shown.length ? <p className="banner-group-empty">No banners here yet{t.section ? ", so this section stays hidden on the shop" : ", so the top of the homepage stays empty"}.</p>
                : <div className="banner-grid">{g.shown.map((b, i) => {
                  const st = statuses.get(b.id)!;
                  return <article key={b.id} className={`banner-card ${b.isActive ? "" : "is-off"}`}>
                    <div className="banner-media" style={{ aspectRatio: SHAPE_RATIO[t.shape] }}>
                      <img src={b.imageUrl} alt={b.title} className="banner-cover" loading="lazy" onError={(e) => e.currentTarget.classList.add("broken")} />
                      <span className="banner-pos" title="Position: lower shows first">#{b.position}</span>
                      <Tooltip title={st.why}><span className={`banner-state ${STATUS_CLASS[st.key]}`}>{st.label}</span></Tooltip>
                    </div>
                    <div className="banner-body">
                      <strong title={b.title}>{b.title}</strong>
                      {b.subtitle && <small className="banner-sub">{b.subtitle}</small>}
                      {st.key !== "live" && st.key !== "disabled" && st.why && <small className={`banner-why ${st.key}`}>{st.why}</small>}
                      {(b.startsAt || b.endsAt) && <small className="banner-dates"><FiCalendar /> {b.startsAt ? dateLabel(b.startsAt) : "Now"} → {b.endsAt ? dateLabel(b.endsAt) : "No end"}</small>}
                      {b.linkUrl ? <a href={linkHref(b.linkUrl)} target="_blank" rel="noreferrer" className="banner-link" title={b.linkUrl}><FiExternalLink /> {b.ctaLabel ? `${b.ctaLabel} · ` : ""}{b.linkUrl}</a> : <small className="banner-nolink">No link: not clickable</small>}
                    </div>
                    {canManage && <footer className="banner-actions">
                      <Tooltip title={b.isActive ? "Switch off" : "Switch on"}><Switch size="small" checked={b.isActive} loading={toggle.isPending && toggle.variables?.id === b.id} onChange={(isActive) => toggle.mutate({ id: b.id, isActive })} /></Tooltip>
                      <span className="spacer" />
                      {reorderable && <><Tooltip title="Show earlier"><Button size="small" type="text" icon={<FiArrowUp />} disabled={i === 0 || reorder.isPending} onClick={() => move(g.shown, i, -1)} /></Tooltip>
                        <Tooltip title="Show later"><Button size="small" type="text" icon={<FiArrowDown />} disabled={i === g.shown.length - 1 || reorder.isPending} onClick={() => move(g.shown, i, 1)} /></Tooltip></>}
                      <Tooltip title="Edit"><Button size="small" type="text" icon={<FiEdit2 />} onClick={() => open(b)} /></Tooltip>
                      <Tooltip title="Duplicate"><Button size="small" type="text" icon={<FiCopy />} loading={duplicate.isPending && duplicate.variables?.id === b.id} onClick={() => duplicate.mutate(b)} /></Tooltip>
                      <Popconfirm title="Delete this banner?" description="This can't be undone." okText="Delete" okButtonProps={{ danger: true }} onConfirm={() => remove.mutateAsync(b.id)}><Button size="small" type="text" danger icon={<FiTrash2 />} /></Popconfirm>
                    </footer>}
                  </article>;
                })}</div>}
            </section>;
          })}</div>}
      </QueryView>
    </>}

    <Modal width={720} open={Boolean(editing)} title={editing === "new" ? "New banner" : "Edit banner"} okText="Save banner" confirmLoading={save.isPending} onCancel={() => setEditing(null)} onOk={() => form.submit()} forceRender>
      <div className="banner-preview-wrap">
        <div className="banner-preview" style={{ aspectRatio: SHAPE_RATIO[formTarget.shape] }}>
          {w.imageUrl ? <img src={w.imageUrl} alt="" /> : <span className="banner-preview-empty"><FiImage /> Upload an image to preview</span>}
          {formTarget.showText && w.imageUrl && <div className="banner-preview-text"><b>{w.title || "Banner title"}</b>{w.subtitle && <span>{w.subtitle}</span>}{w.ctaLabel && w.linkUrl && <i>{w.ctaLabel} →</i>}</div>}
        </div>
        <small>{formTarget.known ? <>Preview for <b>{formTarget.label}</b>. Upload about {SHAPE_SIZES[formTarget.shape]}{formTarget.hint}{formTarget.showText ? "; the title and button are drawn on the image, so keep the image free of text." : mainSlider ? "; with no subtitle or button text only the image is shown, so any text must be part of it." : "; only the image is shown here, so any text must be part of the image."}</> : <>This placement isn&apos;t shown on the shop.</>}</small>
      </div>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
        <Form.Item name="imageUrl" label="Image" rules={[{ required: true, message: "Upload an image" }]}><ImageInput folder="banners" /></Form.Item>
        <Form.Item name="title" label="Title" extra="Also the image's alt text for screen readers." rules={[{ required: true, whitespace: true, max: 120 }]}><Input /></Form.Item>
        <div className="form-grid">
          <Form.Item name="subtitle" label="Subtitle (optional)" extra={mainSlider ? "Filling this (or button text) draws the title and text on the image." : formTarget.showText ? "Shown under the title." : "Not shown in this placement."}><Input maxLength={200} /></Form.Item>
          <Form.Item name="ctaLabel" label="Button text (optional)" extra={mainSlider || formTarget.showText ? "Needs a link to appear." : "Not shown in this placement."}><Input maxLength={30} placeholder="Shop now" /></Form.Item>
        </div>
        <Form.Item name="linkUrl" label="Link (optional)" extra="An https:// URL or a site path such as /products/mango-pickle. Without one, the banner isn't clickable." rules={[{ pattern: /^(https:\/\/\S+|\/\S*)$/, message: "Use https://… or a path starting with /" }]}><Input placeholder="/explore" /></Form.Item>
        <div className="form-grid">
          <Form.Item name="placement" label="Where it shows" extra={<>Add sections in the <b>Homepage sections</b> tab.</>} rules={[{ required: true, message: "Pick where it shows" }]}><Select options={placementOptions} /></Form.Item>
          <Form.Item name="position" label="Position" extra="Lower numbers show first."><InputNumber min={0} max={1000} style={{ width: "100%" }} /></Form.Item>
        </div>
        <Form.Item name="period" label="Show between (optional)" extra="Leave empty to show it until you switch it off." rules={[{ validator: async (_, value) => { if (value?.[0] && value?.[1] && !value[1].isAfter(value[0])) throw new Error("End time must be after start time"); } }]}><DatePicker.RangePicker showTime allowEmpty={[true, true]} style={{ width: "100%" }} /></Form.Item>
        <Form.Item name="isActive" label="Switched on" valuePropName="checked"><Switch /></Form.Item>
      </Form>
    </Modal>
  </div>;
}

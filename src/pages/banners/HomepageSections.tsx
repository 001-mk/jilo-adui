import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Empty, Form, Input, Modal, Popconfirm, Segmented, Select, Space, Switch, Tag, Tooltip, message } from "../../ui";
import { FiArrowDown, FiArrowUp, FiEdit2, FiEye, FiEyeOff, FiPlus, FiTrash2 } from "react-icons/fi";
import type { Banner } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { siteApi, type BannerLayout, type BannerSection, type BannerShape, type HomeSlot } from "../../api/operations";
import { QueryView } from "../../components/ui";
import { isLiveNow, LAYOUT_LABELS, orderSections, placementFor, SHAPE_LABELS, SHAPE_SIZES, SLOT_LABELS } from "./sectionConfig";

/** One-click starting points for the most common homepage blocks. */
const TEMPLATES: { name: string; section: Omit<BannerSection, "id" | "isActive"> }[] = [
  { name: "Hero slider", section: { title: "", layout: "carousel", columns: 1, shape: "wide", slot: "hero", showText: true } },
  { name: "2 side by side", section: { title: "", layout: "grid", columns: 2, shape: "landscape", slot: "after_categories", showText: true } },
  { name: "3 offer tiles", section: { title: "Top offers", layout: "grid", columns: 3, shape: "landscape", slot: "after_promises", showText: false } },
  { name: "4 category tiles", section: { title: "Shop by need", layout: "grid", columns: 4, shape: "square", slot: "after_featured", showText: true } },
  { name: "6 brand tiles", section: { title: "Popular brands", layout: "grid", columns: 6, shape: "square", slot: "after_deals", showText: false } },
  { name: "Horizontal strip", section: { title: "Trending now", layout: "scroll", columns: 4, shape: "portrait", slot: "after_new", showText: true } },
  { name: "Vertical stack", section: { title: "", layout: "stack", columns: 1, shape: "wide", slot: "bottom", showText: false } },
  { name: "Story list", section: { title: "From our sellers", layout: "list", columns: 2, shape: "landscape", slot: "after_bestsellers", showText: true } },
  { name: "Mosaic", section: { title: "This week's picks", layout: "mosaic", columns: 3, shape: "landscape", slot: "after_featured", showText: true } },
];

const newId = () => Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, "a").padEnd(6, "x");

/** Boxes that show at a glance how a section will look on the shop. */
export function LayoutPreview({ section }: { section: Pick<BannerSection, "layout" | "columns" | "shape"> }) {
  const { layout, shape } = section;
  const cols = Math.max(1, Math.min(6, section.columns));
  const box = (i: number, extra = "") => <i key={i} className={`lp-box shape-${shape} ${extra}`} />;
  if (layout === "stack") return <div className="layout-preview lp-stack">{[0, 1, 2].map((i) => box(i))}</div>;
  if (layout === "list") return <div className={`layout-preview lp-list`} style={{ gridTemplateColumns: `repeat(${Math.min(cols, 3)}, 1fr)` }}>{Array.from({ length: Math.min(cols, 3) * 2 }, (_, i) => <span key={i} className="lp-row">{box(i, "lp-thumb")}<span className="lp-lines"><b /><b /></span></span>)}</div>;
  if (layout === "mosaic") return <div className="layout-preview lp-mosaic">{box(0, "lp-big")}{Array.from({ length: Math.max(2, Math.min(cols, 4)) }, (_, i) => box(i + 1))}</div>;
  if (layout === "scroll") return <div className="layout-preview lp-scroll" style={{ gridTemplateColumns: `repeat(${cols}, 1fr) 0.45fr` }}>{Array.from({ length: cols + 1 }, (_, i) => box(i))}</div>;
  const rows = layout === "grid" && cols > 1 ? 2 : 1;
  return <div className={`layout-preview lp-${layout}`}>
    <div className="lp-grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>{Array.from({ length: cols * rows }, (_, i) => box(i))}</div>
    {layout === "carousel" && <span className="lp-dots"><b className="on" /><b /><b /></span>}
  </div>;
}

export default function HomepageSections({ banners, canManage, onAddBanner, onDirtyChange }: { banners: Banner[]; canManage: boolean; onAddBanner: (placement: string) => void; onDirtyChange?: (dirty: boolean) => void }) {
  const client = useQueryClient();
  const settings = useQuery({ queryKey: ["site-settings"], queryFn: siteApi.get });
  const [sections, setSections] = useState<BannerSection[]>([]);
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState<BannerSection | null>(null);
  const [form] = Form.useForm<BannerSection>();
  const live = { layout: Form.useWatch("layout", form) as BannerLayout | undefined, columns: Form.useWatch("columns", form) as number | undefined, shape: Form.useWatch("shape", form) as BannerShape | undefined };
  useEffect(() => { if (settings.data && !dirty) setSections(settings.data.homepage?.sections ?? []); }, [settings.data, dirty]);
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);

  const save = useMutation({
    mutationFn: (next: BannerSection[]) => siteApi.saveHomepage({ sections: next }),
    onSuccess: () => { message.success("Homepage saved. The shop updates within a minute."); setDirty(false); client.invalidateQueries({ queryKey: ["site-settings"] }); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const update = (next: BannerSection[]) => { setSections(next); setDirty(true); };
  // Shown in homepage order: by slot, then the order within the slot.
  const ordered = orderSections(sections);
  /** The section next to this one in the same slot (order only matters within a slot). */
  const neighbour = (id: string, by: -1 | 1) => { const peers = ordered.filter((o) => o.s.slot === ordered.find((x) => x.s.id === id)?.s.slot); const j = peers.findIndex((o) => o.s.id === id); return peers[j + by]; };
  const move = (id: string, by: -1 | 1) => {
    const a = ordered.find((o) => o.s.id === id); const b = neighbour(id, by); if (!a || !b) return;
    const next = [...sections]; next[a.i] = b.s; next[b.i] = a.s; update(next);
  };
  const now = Date.now();
  const count = (s: BannerSection) => { const mine = banners.filter((b) => b.placement === placementFor(s)); return { live: mine.filter((b) => isLiveNow(b, now)).length, total: mine.length }; };
  const open = (s: BannerSection) => { setEditing(s); form.setFieldsValue(s); };
  const addFrom = (t: (typeof TEMPLATES)[number]) => open({ ...t.section, id: newId(), isActive: true });
  const commit = (v: BannerSection) => {
    if (!editing) return;
    const clean = { ...editing, ...v, title: v.title?.trim() || undefined, subtitle: v.subtitle?.trim() || undefined };
    update(sections.some((s) => s.id === editing.id) ? sections.map((s) => (s.id === editing.id ? clean : s)) : [...sections, clean]);
    setEditing(null);
  };

  return <QueryView query={settings} label="homepage">
    <Alert className="page-alert" type="info" showIcon message="Build the homepage from banner sections" description="Pick a layout (slider, grid, horizontal, vertical, list or mosaic), how many banners sit side by side (1–6), their shape and where on the page the section goes. Then add banners to it. Without a hero section, the shop keeps its usual top slider (banners with placement “home”)." />
    {canManage && <article className="panel" style={{ padding: 16 }}>
      <h4 style={{ marginTop: 0 }}>Add a section</h4>
      <div className="template-grid">{TEMPLATES.map((t) => <button key={t.name} type="button" className="template-card" onClick={() => addFrom(t)}><LayoutPreview section={t.section} /><span>{t.name}</span></button>)}</div>
    </article>}
    {dirty && <Alert className="page-alert" type="warning" showIcon message="Unsaved changes" action={<Space><Button size="small" onClick={() => { setDirty(false); setSections(settings.data?.homepage?.sections ?? []); }}>Discard</Button><Button size="small" type="primary" loading={save.isPending} onClick={() => save.mutate(sections)}>Save homepage</Button></Space>} />}
    {!sections.length ? <article className="panel"><Empty description="No banner sections yet. Pick a template above." /></article> : (
      <div className="section-list">
        {ordered.map(({ s }) => {
          const n = count(s);
          return <article key={s.id} className={`panel section-card ${s.isActive ? "" : "is-off"}`}>
            <LayoutPreview section={s} />
            <div className="section-card-body">
              <Space size={6} wrap><strong>{s.title || LAYOUT_LABELS[s.layout].label}</strong><Tag>{LAYOUT_LABELS[s.layout].label}</Tag><Tag>{s.columns} across</Tag><Tag>{SHAPE_LABELS[s.shape]}</Tag>{!s.isActive && <Tag color="default">Hidden</Tag>}</Space>
              <small className="modal-copy">{SLOT_LABELS[s.slot]} · {n.live ? `${n.live} live banner${n.live === 1 ? "" : "s"}${n.total > n.live ? ` (+${n.total - n.live} off, scheduled or expired)` : ""}` : <span style={{ color: "var(--ui-danger)" }}>{n.total ? `none of its ${n.total} banner${n.total === 1 ? " is" : "s are"} live, so it won't show` : "no banners yet, so it won't show"}</span>} · placement <code>{placementFor(s)}</code></small>
            </div>
            {canManage && <Space wrap>
              <Button size="small" icon={<FiPlus />} onClick={() => onAddBanner(placementFor(s))}>Banner</Button>
              <Tooltip title="Move up (within the same spot on the page)"><Button size="small" icon={<FiArrowUp />} disabled={!neighbour(s.id, -1)} onClick={() => move(s.id, -1)} /></Tooltip>
              <Tooltip title="Move down (within the same spot on the page)"><Button size="small" icon={<FiArrowDown />} disabled={!neighbour(s.id, 1)} onClick={() => move(s.id, 1)} /></Tooltip>
              <Tooltip title={s.isActive ? "Hide" : "Show"}><Button size="small" icon={s.isActive ? <FiEyeOff /> : <FiEye />} onClick={() => update(sections.map((x) => (x.id === s.id ? { ...x, isActive: !x.isActive } : x)))} /></Tooltip>
              <Button size="small" icon={<FiEdit2 />} onClick={() => open(s)} />
              <Popconfirm title="Remove this section?" description="Its banners stay in the banner list." onConfirm={() => update(sections.filter((x) => x.id !== s.id))}><Button size="small" danger icon={<FiTrash2 />} /></Popconfirm>
            </Space>}
          </article>;
        })}
      </div>
    )}
    <Modal width={640} open={Boolean(editing)} title={editing && sections.some((s) => s.id === editing.id) ? "Edit section" : "New section"} okText="Done" onCancel={() => setEditing(null)} onOk={() => form.submit()} forceRender>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={commit}>
        {live.layout && <div style={{ marginBottom: 16 }}><LayoutPreview section={{ layout: live.layout, columns: live.columns ?? 1, shape: live.shape ?? "landscape" }} /></div>}
        <div className="form-grid">
          <Form.Item name="title" label="Heading (optional)"><Input maxLength={80} placeholder="e.g. Festive offers" /></Form.Item>
          <Form.Item name="subtitle" label="Sub-heading (optional)"><Input maxLength={160} /></Form.Item>
        </div>
        <Form.Item name="layout" label="Layout" extra={live.layout ? LAYOUT_LABELS[live.layout].hint : undefined}><Segmented options={(Object.keys(LAYOUT_LABELS) as BannerLayout[]).map((v) => ({ value: v, label: LAYOUT_LABELS[v].label }))} /></Form.Item>
        {live.layout !== "stack" && <Form.Item name="columns" label="Banners side by side (desktop)" extra="Phones show fewer so banners stay readable."><Segmented options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} /></Form.Item>}
        <div className="form-grid">
          <Form.Item name="shape" label="Banner shape" extra={live.shape ? `Upload images about ${SHAPE_SIZES[live.shape]}.` : undefined}><Select options={(Object.keys(SHAPE_LABELS) as BannerShape[]).map((v) => ({ value: v, label: SHAPE_LABELS[v] }))} /></Form.Item>
          <Form.Item name="slot" label="Where on the homepage"><Select options={(Object.keys(SLOT_LABELS) as HomeSlot[]).map((v) => ({ value: v, label: SLOT_LABELS[v] }))} /></Form.Item>
        </div>
        <Space size="large" wrap>
          <Form.Item name="showText" label="Show banner title & button on the image" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name="isActive" label="Visible" valuePropName="checked"><Switch /></Form.Item>
        </Space>
        <p className="modal-copy">Tip: upload images in the chosen shape. Text is drawn by the shop, so keep it out of the image when “Show banner title” is on.</p>
      </Form>
    </Modal>
    {dirty && <div className="sticky-save"><Button type="primary" size="large" loading={save.isPending} onClick={() => save.mutate(sections)}>Save homepage</Button></div>}
  </QueryView>;
}

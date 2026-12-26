import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, ColorPicker, DatePicker, Empty, Form, Input, InputNumber, Modal, Select, Space, Switch, Table, Tabs, Tag, Tooltip, message } from "../../ui";
import dayjs from "dayjs";
import { FiArrowDown, FiArrowUp, FiEdit2, FiExternalLink, FiImage, FiPercent, FiPlus, FiRotateCcw, FiSearch, FiShoppingBag, FiTrash2 } from "react-icons/fi";
import { vendorApi, vendorPortalApi, type VendorDetail } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { storefrontApi, type ShopCategory, type StoreBanner, type StoreBannerInput, type StoreDesign, type StoreSection } from "../../api/operations";
import { ImageInput, PageHero, QueryView } from "../../components/ui";
import RichText from "../../components/RichText";

const STOREFRONT = (import.meta.env.VITE_STOREFRONT_URL || "").replace(/\/+$/, "");
const SECTION_LABELS: Record<StoreSection, { label: string; hint: string }> = {
  banners: { label: "Banner slider", hint: "Your banners, one after another" },
  offers: { label: "Offers", hint: "Your public coupon codes and products on sale" },
  featured: { label: "Featured products", hint: "Up to 12 products you pick" },
  categories: { label: "Categories", hint: "Shortcuts to your product categories" },
  new: { label: "New arrivals", hint: "Your newest products" },
  bestsellers: { label: "Best sellers", hint: "What sells most" },
  deals: { label: "Deals", hint: "Discounted products, biggest discount first" },
  reviews: { label: "Customer reviews", hint: "Latest reviews of your products" },
};
const ALL_SECTIONS = Object.keys(SECTION_LABELS) as StoreSection[];
const PRESETS = ["#FF7900", "#1E7F4F", "#2563EB", "#B91C1C", "#7C3AED", "#DB2777", "#0F766E", "#111827"];
const SOCIAL = [
  { key: "instagram", label: "Instagram", placeholder: "https://instagram.com/yourshop" },
  { key: "facebook", label: "Facebook", placeholder: "https://facebook.com/yourshop" },
  { key: "youtube", label: "YouTube", placeholder: "https://youtube.com/@yourshop" },
  { key: "website", label: "Website", placeholder: "https://yourshop.com" },
] as const;
/** Same rule as the API. */
const INTERNAL_LINK = /^\/[\w\-/?=&%.#]*$/;
const HTTPS = /^https:\/\/[^\s/$.?#].[^\s]*$/;
const WHATSAPP = /^\+?[0-9 ]{10,15}$/;
const TABS = ["design", "banners", "about", "offers"] as const;
type Tab = (typeof TABS)[number];

/** WCAG contrast of white text on a colour (buttons and the announcement strip use the shop colour). */
function contrastWithWhite(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return 21;
  const [r, g, b] = [0, 2, 4].map((i) => { const v = parseInt(m[1]!.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 1.05 / (0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05);
}
/** Below this, white text on the shop colour is hard to read (yellows, pastels). Same cut-off as the storefront. */
const LIGHT = 2.5;
/** The text colour the shop uses on the shop colour (same rule as the storefront). */
const inkOn = (hex: string) => (contrastWithWhite(hex) >= LIGHT ? "#fff" : "#111827");

/** Seller Hub: design your own shop page (colours, banners, sections, about and policies). */
export default function ShopDesign() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = (TABS as readonly string[]).includes(params.get("tab") ?? "") ? (params.get("tab") as Tab) : "design";
  const store = useQuery({ queryKey: ["my-store"], queryFn: vendorPortalApi.myApplication });
  const q = useQuery({ queryKey: ["my-storefront"], queryFn: storefrontApi.mine });
  const shopUrl = store.data?.slug && STOREFRONT ? `${STOREFRONT}/store/${store.data.slug}` : null;
  return <div className="modern-page">
    <PageHero kicker="Seller Hub" title="My shop page" description="Your own shop inside the marketplace: your colour, banners, offers and the sections customers see first. Logo, cover image and description are in Store profile.">
      <Space wrap>
        <Link to="/store/profile"><Button>Logo & cover</Button></Link>
        {shopUrl && <Button type="primary" icon={<FiExternalLink />} href={shopUrl} target="_blank" rel="noreferrer">View my shop</Button>}
      </Space>
    </PageHero>
    {store.data && store.data.status !== "approved" && <Alert className="page-alert" type="info" showIcon message="Customers can't see your shop yet" description="It opens once the marketplace approves your store. You can prepare the design now." />}
    <QueryView query={q} label="shop page">
      {q.data && <Tabs activeKey={tab} onChange={(k) => setParams((p) => { const n = new URLSearchParams(p); if (k === "design") n.delete("tab"); else n.set("tab", k); return n; }, { replace: true })} items={[
        { key: "design", label: "Look & sections", children: <DesignForm design={q.data.design} categories={q.data.categories ?? []} banners={q.data.banners} store={store.data} /> },
        { key: "banners", label: `Banners (${q.data.banners.length})`, children: <Banners banners={q.data.banners} slug={store.data?.slug} categories={q.data.categories ?? []} themeColor={q.data.design.themeColor} /> },
        { key: "about", label: "About & policies", children: <AboutForm design={q.data.design} /> },
        { key: "offers", label: "Offers", children: <OffersHelp /> },
      ]} />}
    </QueryView>
  </div>;
}

function useSave() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: storefrontApi.save,
    onSuccess: (data) => { client.setQueryData(["my-storefront"], data); message.success("Saved. Your shop updates within a minute."); },
    onError: (e) => message.error(getAuthError(e)),
  });
}

type Draft = { themeColor: string; tagline: string; announcement: string; sections: StoreSection[]; featuredProductIds: string[]; menuCategoryIds: string[]; social: Record<string, string> };
const draftOf = (d: StoreDesign): Draft => ({ themeColor: d.themeColor.toUpperCase(), tagline: d.tagline ?? "", announcement: d.announcement ?? "", sections: d.sections, featuredProductIds: d.featuredProductIds, menuCategoryIds: d.menuCategoryIds ?? [], social: Object.fromEntries(Object.entries(d.social ?? {}).filter(([, v]) => v)) as Record<string, string> });
const cleanSocial = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v));

function DesignForm({ design, categories, banners, store }: { design: StoreDesign; categories: ShopCategory[]; banners: StoreBanner[]; store?: VendorDetail }) {
  const save = useSave();
  const saved = useMemo(() => draftOf(design), [design]);
  const [d, setD] = useState<Draft>(saved);
  const [base, setBase] = useState(saved);
  // A save or refetch replaces the starting point (without an effect).
  if (base !== saved) { setBase(saved); setD(saved); }
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const products = useQuery({ queryKey: ["my-products-picker"], queryFn: () => vendorApi.products.list({ limit: 100, status: "active", sort: "best_selling" }) });
  const move = (i: number, dir: -1 | 1) => setD((x) => { const n = [...x.sections]; [n[i], n[i + dir]] = [n[i + dir]!, n[i]!]; return { ...x, sections: n }; });
  const toggle = (k: StoreSection, on: boolean) => setD((x) => ({ ...x, sections: on ? [...x.sections, k] : x.sections.filter((s) => s !== k) }));
  const body = { ...d, tagline: d.tagline.trim(), announcement: d.announcement.trim(), social: cleanSocial(d.social) };
  const dirty = JSON.stringify(body) !== JSON.stringify({ ...saved, social: cleanSocial(saved.social) });
  const socialErrors = Object.fromEntries(Object.entries(d.social).filter(([k, v]) => v.trim() && (k === "whatsapp" ? !WHATSAPP.test(v.trim()) : !HTTPS.test(v.trim()))).map(([k]) => [k, k === "whatsapp" ? "10–15 digits with the country code, e.g. +91 98765 43210" : "A full link starting with https://"]));
  const contrast = contrastWithWhite(d.themeColor);
  const live = (products.data?.items ?? []);
  const featuredOptions = [...live.map((p) => ({ value: p.id, label: p.name })), ...d.featuredProductIds.filter((id) => !live.some((p) => p.id === id)).map((id) => ({ value: id, label: "Product no longer live (remove it)" }))];
  const menuNames = (d.menuCategoryIds.length ? d.menuCategoryIds.map((id) => categories.find((c) => c.id === id)?.name).filter(Boolean) : [...categories].sort((a, b) => b.products - a.products).slice(0, 4).map((c) => c.name)) as string[];
  const liveBanners = banners.filter((b) => b.isActive && !b.hiddenByAdmin && (!b.endsAt || new Date(b.endsAt) > new Date())).length;
  // Sections that are on but will be skipped because they have nothing to show yet.
  const emptyNote: Partial<Record<StoreSection, string>> = {
    banners: liveBanners ? undefined : "No live banners yet: add one on the Banners tab",
    featured: d.featuredProductIds.length ? undefined : "Pick featured products below",
    categories: categories.length ? undefined : "Shown once you have live products",
  };

  return <div className="shop-design-grid">
    <Space orientation="vertical" size="large" style={{ width: "100%" }}>
      <article className="panel" style={{ padding: 20 }}>
        <h3 style={{ marginTop: 0 }}>Brand</h3>
        <Space orientation="vertical" style={{ width: "100%" }}>
          <Space wrap align="center"><span>Shop colour</span><ColorPicker value={d.themeColor} onChangeComplete={(c) => set("themeColor", c.toHexString().toUpperCase().slice(0, 7))} presets={[{ label: "Suggestions", colors: PRESETS }]} showText /><span className="modal-copy">Buttons, links, highlights and the announcement strip.</span></Space>
          {contrast < LIGHT && <Alert type="warning" showIcon message="This colour is very light" description="Buttons on your shop use white text, which is hard to read on it. Pick a darker shade, or one of the suggestions." />}
          <Input maxLength={120} showCount value={d.tagline} onChange={(e) => set("tagline", e.target.value)} placeholder="Tagline, e.g. Spices straight from our farm in Idukki" aria-label="Tagline" />
          <Input maxLength={160} showCount value={d.announcement} onChange={(e) => set("announcement", e.target.value)} placeholder="Announcement strip (optional), e.g. Free delivery above ₹499 this week" aria-label="Announcement strip" />
          <h4 style={{ margin: "8px 0 0" }}>Social links <small className="modal-copy">(shop footer)</small></h4>
          <div className="form-grid shop-social">
            {SOCIAL.map((s) => <div key={s.key}><Input addonBefore={s.label} value={d.social[s.key] ?? ""} status={socialErrors[s.key] ? "error" : undefined} onChange={(e) => set("social", { ...d.social, [s.key]: e.target.value })} placeholder={s.placeholder} inputMode="url" />{socialErrors[s.key] && <small className="field-error">{socialErrors[s.key]}</small>}</div>)}
            <div><Input addonBefore="WhatsApp" value={d.social.whatsapp ?? ""} status={socialErrors.whatsapp ? "error" : undefined} onChange={(e) => set("social", { ...d.social, whatsapp: e.target.value })} placeholder="+91 98765 43210" inputMode="tel" />{socialErrors.whatsapp ? <small className="field-error">{socialErrors.whatsapp}</small> : d.social.whatsapp?.trim() && <small className="modal-copy">Opens <a href={`https://wa.me/${d.social.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">wa.me/{d.social.whatsapp.replace(/\D/g, "")}</a></small>}</div>
          </div>
        </Space>
      </article>
      <article className="panel" style={{ padding: 20 }}>
        <h3 style={{ marginTop: 0 }}>Shop home sections</h3>
        <p className="modal-copy">Switch sections on and put them in the order customers see them. Sections with nothing to show are skipped.</p>
        <div className="shop-sections">
          {[...d.sections, ...ALL_SECTIONS.filter((k) => !d.sections.includes(k))].map((k) => {
            const on = d.sections.includes(k); const i = d.sections.indexOf(k); const note = on ? emptyNote[k] : undefined;
            return <div key={k} className={`shop-section-row${on ? "" : " off"}`}>
              <Switch size="small" checked={on} onChange={(v) => toggle(k, v)} aria-label={`Show ${SECTION_LABELS[k].label}`} />
              {on && <span className="shop-section-num">{i + 1}</span>}
              <span style={{ flex: 1 }}><strong>{SECTION_LABELS[k].label}</strong><br /><small className="modal-copy">{SECTION_LABELS[k].hint}</small>{note && <><br /><small className="shop-section-note">{note}</small></>}</span>
              {on && <Space><Button size="small" icon={<FiArrowUp />} disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up" /><Button size="small" icon={<FiArrowDown />} disabled={i === d.sections.length - 1} onClick={() => move(i, 1)} aria-label="Move down" /></Space>}
            </div>;
          })}
        </div>
        <h4 style={{ marginTop: 18 }}>Shop menu</h4>
        <p className="modal-copy">Categories in your shop&apos;s navigation bar, in the order you pick them (up to 8). Empty: your biggest categories automatically.</p>
        <Select mode="multiple" style={{ width: "100%" }} maxCount={8} value={d.menuCategoryIds} onChange={(v: string[]) => set("menuCategoryIds", v)} allowClear placeholder={categories.length ? "Automatic: your biggest categories" : "Add live products to choose categories"}
          disabled={!categories.length} optionFilterProp="label" options={categories.map((c) => ({ value: c.id, label: `${c.name} (${c.products})` }))} aria-label="Shop menu categories" />
        <h4 style={{ marginTop: 18 }}>Featured products {!d.sections.includes("featured") && <Tag>section off</Tag>}</h4>
        <p className="modal-copy">Shown in the order you pick them. Only live products can be featured.</p>
        <Select mode="multiple" style={{ width: "100%" }} maxCount={12} value={d.featuredProductIds} onChange={(v: string[]) => set("featuredProductIds", v)} loading={products.isLoading} placeholder={live.length ? "Pick up to 12 live products" : "No live products yet"} optionFilterProp="label"
          options={featuredOptions} aria-label="Featured products" />
      </article>
      <div className="contact-save-bar shop-save-bar">
        <Button type="primary" size="large" disabled={!dirty || Object.keys(socialErrors).length > 0} loading={save.isPending} onClick={() => save.mutate(body)}>{dirty ? "Save look & sections" : "Saved"}</Button>
        {dirty && <Button icon={<FiRotateCcw />} onClick={() => setD(saved)}>Discard changes</Button>}
        {dirty && <Tag color="orange">Unsaved changes</Tag>}
        {Object.keys(socialErrors).length > 0 && <small className="field-error">Fix the social links first</small>}
      </div>
    </Space>
    <ShopPreview d={d} store={store} menu={menuNames} />
  </div>;
}

/** The top of the shop as customers see it: announcement strip, name, tagline, menu and section order. */
function ShopPreview({ d, store, menu }: { d: Draft; store?: VendorDetail; menu: string[] }) {
  const ink = inkOn(d.themeColor);
  return <aside className="panel shop-preview" aria-label="Preview">
    <h4 style={{ marginTop: 0 }}>Preview</h4>
    <div className="shop-preview-frame">
      {d.announcement.trim() && <div className="shop-preview-strip" style={{ background: d.themeColor, color: ink }}>{d.announcement}</div>}
      <div className="shop-preview-head">
        {store?.logoUrl ? <img src={store.logoUrl} alt="" /> : <span className="shop-preview-logo" style={{ background: d.themeColor, color: ink }}><FiShoppingBag /></span>}
        <span><strong>{store?.storeName ?? "Your shop"}</strong>{d.tagline.trim() && <small>{d.tagline}</small>}</span>
        <FiSearch style={{ marginLeft: "auto", color: "#94a3b8" }} />
      </div>
      <div className="shop-preview-menu">
        <span style={{ color: d.themeColor, borderColor: d.themeColor }}>Home</span><span>All products</span>{menu.slice(0, 4).map((m) => <span key={m}>{m}</span>)}
      </div>
      <ol className="shop-preview-sections">{d.sections.map((s) => <li key={s}>{SECTION_LABELS[s].label}</li>)}</ol>
      <div style={{ padding: "0 12px 12px" }}><span className="shop-preview-btn" style={{ background: d.themeColor, color: ink }}>Add to cart</span></div>
    </div>
    <p className="modal-copy" style={{ marginBottom: 0, fontSize: 12 }}>Logo and cover image come from <Link to="/store/profile">Store profile</Link>.</p>
  </aside>;
}

function AboutForm({ design }: { design: StoreDesign }) {
  const save = useSave();
  const [form] = Form.useForm<Pick<StoreDesign, "about" | "shippingPolicy" | "returnPolicy">>();
  useEffect(() => { form.setFieldsValue({ about: design.about, shippingPolicy: design.shippingPolicy, returnPolicy: design.returnPolicy }); }, [design, form]);
  const v = Form.useWatch([], form) as Pick<StoreDesign, "about" | "shippingPolicy" | "returnPolicy"> | undefined;
  const norm = (x?: string) => (x ?? "").replace(/<p><br><\/p>/g, "").trim();
  const dirty = Boolean(v) && (["about", "shippingPolicy", "returnPolicy"] as const).some((k) => norm(v?.[k]) !== norm(design[k]));
  return <article className="panel" style={{ padding: 20 }}>
    {!norm(design.about) && <Alert className="page-alert" type="info" showIcon message="Tell customers who you are" description="Shops with a story sell more: who makes the products, where, and what makes them special. It is shown on your shop's About tab." />}
    <Form form={form} layout="vertical" onFinish={(x) => save.mutate(x)}>
      <Form.Item name="about" label="About your shop" extra="Your story, what makes your products special, how they are made."><RichText height={300} placeholder="We are a family business from…" /></Form.Item>
      <Form.Item name="shippingPolicy" label="Shipping (optional)" extra="Dispatch times, packaging, areas you deliver locally."><RichText height={200} images={false} placeholder="Orders are packed within 24 hours…" /></Form.Item>
      <Form.Item name="returnPolicy" label="Returns (optional)" extra="The marketplace return policy always applies; add anything extra you offer."><RichText height={200} images={false} placeholder="Unopened items can be returned within…" /></Form.Item>
      <Space>
        <Button type="primary" htmlType="submit" disabled={!dirty} loading={save.isPending}>{dirty ? "Save about & policies" : "Saved"}</Button>
        {dirty && <Tag color="orange">Unsaved changes</Tag>}
      </Space>
    </Form>
  </article>;
}

type BannerForm = StoreBannerInput & { range?: [dayjs.Dayjs | null, dayjs.Dayjs | null] };

function Banners({ banners, slug, categories, themeColor }: { banners: StoreBanner[]; slug?: string; categories: ShopCategory[]; themeColor: string }) {
  const client = useQueryClient();
  const [editing, setEditing] = useState<Partial<StoreBanner> | null>(null);
  const [form] = Form.useForm<BannerForm>();
  const refresh = () => client.invalidateQueries({ queryKey: ["my-storefront"] });
  const onError = (e: unknown) => message.error(getAuthError(e));
  const products = useQuery({ queryKey: ["my-products-picker"], queryFn: () => vendorApi.products.list({ limit: 100, status: "active", sort: "best_selling" }), enabled: Boolean(editing) });
  const shop = slug ? `/store/${slug}` : null;
  const linkOptions = [
    ...(shop ? [{ label: "Your shop", options: [{ value: `${shop}?tab=products`, label: "All your products" }, { value: `${shop}?tab=products&deals=1`, label: "Your deals (products on sale)" }, { value: `${shop}?tab=about`, label: "Your About page" }] }] : []),
    ...(shop && categories.length ? [{ label: "A category in your shop", options: categories.map((c) => ({ value: `${shop}?tab=products&category=${c.id}`, label: c.name })) }] : []),
    { label: "One of your products", options: (products.data?.items ?? []).map((p) => ({ value: `/products/${p.slug}`, label: p.name })) },
  ];
  const save = useMutation({
    mutationFn: ({ range, ...v }: BannerForm) => {
      // null clears a field that was filled in before (texts, link, phone image, dates).
      const opt = (x?: string | null) => (x && x.trim() ? x.trim() : editing?.id ? null : undefined);
      const body = { ...v, mobileImageUrl: opt(v.mobileImageUrl), title: opt(v.title), subtitle: opt(v.subtitle), ctaLabel: opt(v.ctaLabel), link: opt(v.link),
        startsAt: range?.[0]?.toISOString() ?? (editing?.id ? null : undefined), endsAt: range?.[1]?.toISOString() ?? (editing?.id ? null : undefined) } as StoreBannerInput;
      return editing?.id ? storefrontApi.updateBanner(editing.id, body) : storefrontApi.addBanner(body);
    },
    onSuccess: () => { message.success("Banner saved"); setEditing(null); void refresh(); }, onError,
  });
  const patch = useMutation({ mutationFn: ({ id, ...d }: { id: string } & Partial<StoreBannerInput>) => storefrontApi.updateBanner(id, d), onSuccess: () => refresh(), onError });
  const remove = useMutation({ mutationFn: storefrontApi.removeBanner, onSuccess: () => { message.success("Banner removed"); void refresh(); }, onError });
  const open = (b: Partial<StoreBanner>) => {
    setEditing(b);
    form.setFieldsValue({ imageUrl: b.imageUrl ?? "", mobileImageUrl: b.mobileImageUrl ?? undefined, title: b.title ?? "", subtitle: b.subtitle ?? "", ctaLabel: b.ctaLabel ?? "", link: b.link ?? "", position: b.position ?? banners.length,
      range: [b.startsAt ? dayjs(b.startsAt) : null, b.endsAt ? dayjs(b.endsAt) : null] });
  };
  const now = new Date();
  const status = (b: StoreBanner) => b.hiddenByAdmin ? <Tag color="red">Hidden by marketplace</Tag> : !b.isActive ? <Tag>Off</Tag>
    : b.startsAt && new Date(b.startsAt) > now ? <Tag color="blue">Starts {dayjs(b.startsAt).format("D MMM")}</Tag> : b.endsAt && new Date(b.endsAt) <= now ? <Tag>Ended</Tag> : <Tag color="green">Live</Tag>;
  const sorted = [...banners].sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt));
  // Renumber the whole list 0…n so the order is unambiguous after a move.
  const reorder = useMutation({
    mutationFn: async (order: StoreBanner[]) => { for (const [i, b] of order.entries()) if (b.position !== i) await storefrontApi.updateBanner(b.id, { position: i }); },
    onSuccess: () => refresh(), onError: (e) => { onError(e); void refresh(); },
  });
  const swap = (i: number, dir: -1 | 1) => { const n = [...sorted]; [n[i], n[i + dir]] = [n[i + dir]!, n[i]!]; reorder.mutate(n); };
  const w = Form.useWatch([], form) as BannerForm | undefined;
  return <article className="panel directory-panel">
    <div className="table-toolbar wrap"><Button type="primary" icon={<FiPlus />} disabled={banners.length >= 8} onClick={() => open({})}>Add banner</Button><small className="modal-copy">{banners.length} of 8. Wide images work best: 1600 × 500 px (and 800 × 600 for phones).</small></div>
    {banners.some((b) => b.hiddenByAdmin) && <Alert className="catalog-explainer" type="warning" showIcon message="The marketplace hid a banner" description={banners.filter((b) => b.hiddenByAdmin).map((b) => `${b.title ?? "Banner"}: ${b.hiddenReason ?? "against the banner rules"}`).join(" · ")} />}
    <Table rowKey="id" dataSource={sorted} pagination={false} scroll={{ x: 760 }} locale={{ emptyText: <Empty image={<FiImage size={40} />} description="No banners yet: add one to announce a sale, a festival offer or a new product" /> }} columns={[
      { title: "Order", width: 90, render: (_: unknown, _b: StoreBanner, i: number) => <Space size={2}><Button size="small" icon={<FiArrowUp />} disabled={i === 0 || reorder.isPending} onClick={() => swap(i, -1)} aria-label="Move up" /><Button size="small" icon={<FiArrowDown />} disabled={i === sorted.length - 1 || reorder.isPending} onClick={() => swap(i, 1)} aria-label="Move down" /></Space> },
      { title: "Banner", render: (_: unknown, b: StoreBanner) => <div className="person-cell"><img src={b.imageUrl} alt="" style={{ width: 120, height: 40, objectFit: "cover", borderRadius: 8 }} /><span><strong>{b.title || "No headline"}</strong><small>{b.link ? `Opens ${b.link}` : "Not clickable"}</small></span></div> },
      { title: "Shows", render: (_: unknown, b: StoreBanner) => b.startsAt || b.endsAt ? `${b.startsAt ? dayjs(b.startsAt).format("D MMM") : "Now"} → ${b.endsAt ? dayjs(b.endsAt).format("D MMM YYYY") : "no end"}` : "Always" },
      { title: "Status", render: (_: unknown, b: StoreBanner) => status(b) },
      { title: "On", render: (_: unknown, b: StoreBanner) => <Switch size="small" checked={b.isActive} onChange={() => patch.mutate({ id: b.id, isActive: !b.isActive })} aria-label="Banner on" /> },
      { title: "", render: (_: unknown, b: StoreBanner) => <Space><Button size="small" icon={<FiEdit2 />} onClick={() => open(b)} aria-label="Edit banner" /><Button size="small" danger icon={<FiTrash2 />} aria-label="Remove banner" onClick={() => Modal.confirm({ title: "Remove this banner?", okButtonProps: { danger: true }, okText: "Remove", onOk: () => remove.mutateAsync(b.id) })} /></Space> },
    ]} />
    <Modal open={Boolean(editing)} title={editing?.id ? "Edit banner" : "New banner"} width={720} onCancel={() => setEditing(null)} onOk={() => form.submit()} okText="Save" confirmLoading={save.isPending} forceRender destroyOnHidden>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
        <div className="banner-preview" style={{ backgroundImage: w?.imageUrl ? `url("${w.imageUrl}")` : undefined }} aria-label="Banner preview">
          {!w?.imageUrl && <span className="banner-preview-empty"><FiImage /> Upload an image to see the banner</span>}
          {(w?.title || w?.subtitle || w?.ctaLabel) && <div className="banner-preview-text">
            {w?.title && <strong>{w.title}</strong>}{w?.subtitle && <span>{w.subtitle}</span>}
            {w?.ctaLabel && <em style={{ background: themeColor, color: inkOn(themeColor) }}>{w.ctaLabel}</em>}
          </div>}
        </div>
        <div className="form-grid">
          <Form.Item name="imageUrl" label="Image (wide)" rules={[{ required: true, message: "Upload an image" }]}><ImageInput folder="stores" /></Form.Item>
          <Form.Item name="mobileImageUrl" label="Phone image (optional)" extra="Without one, phones show the wide image."><ImageInput folder="stores" /></Form.Item>
          <Form.Item name="title" label="Headline"><Input maxLength={80} placeholder="Onam sale" /></Form.Item>
          <Form.Item name="ctaLabel" label="Button text" extra={w?.ctaLabel && !w?.link ? "Add where it opens, or the button does nothing." : undefined}><Input maxLength={30} placeholder="Shop now" /></Form.Item>
        </div>
        <Form.Item name="subtitle" label="Line under the headline"><Input maxLength={160} placeholder="20% off all pepper and cardamom" /></Form.Item>
        <Form.Item label="Opens">
          <Space.Compact block>
            <Select style={{ width: "45%" }} showSearch optionFilterProp="label" placeholder="Pick a page…" loading={products.isLoading} value={null} options={linkOptions} onChange={(v: string) => form.setFieldValue("link", v)} aria-label="Pick a page for the banner" />
            <Form.Item name="link" noStyle rules={[{ pattern: INTERNAL_LINK, message: "Start with / (a page on this marketplace)" }]}><Input maxLength={200} placeholder="…or type a path, e.g. /store/your-shop?tab=products" allowClear /></Form.Item>
          </Space.Compact>
        </Form.Item>
        <div className="form-grid">
          <Form.Item name="range" label="Show between (optional)" rules={[{ validator: async (_: unknown, r?: [dayjs.Dayjs | null, dayjs.Dayjs | null]) => { if (r?.[0] && r?.[1] && !r[0].isBefore(r[1])) throw new Error("The start must be before the end"); if (r?.[1] && r[1].isBefore(dayjs())) throw new Error("That end time has passed"); } }]}><DatePicker.RangePicker showTime allowEmpty={[true, true]} /></Form.Item>
          <Form.Item name="position" label="Order" extra="Lower shows first."><InputNumber min={0} max={100} /></Form.Item>
        </div>
      </Form>
    </Modal>
  </article>;
}

function OffersHelp() {
  return <article className="panel" style={{ padding: 20 }}>
    <h3 style={{ marginTop: 0 }}><FiPercent /> Offers on your shop</h3>
    <p className="modal-copy">Your shop&apos;s Offers section and Deals menu fill in automatically:</p>
    <ul className="modal-copy">
      <li><strong>Your coupon codes</strong> marked &ldquo;Show on product pages&rdquo; (Store coupons). Customers copy the code and use it at checkout; you fund the discount.</li>
      <li><strong>Products on sale</strong>: any product whose price is below its MRP. They also appear in &ldquo;Deals&rdquo; when that section is on.</li>
    </ul>
    <Space wrap><Link to="/store/coupons"><Button type="primary">Manage store coupons</Button></Link><Link to="/product/all_product"><Button>Set MRP on products</Button></Link><Tooltip title="Tip: a banner pointing to your deals page makes offers easy to find"><Link to="?tab=banners"><Button>Add a banner</Button></Link></Tooltip></Space>
  </article>;
}

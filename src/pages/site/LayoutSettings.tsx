import { useSearchParams } from "react-router-dom";
import { adminApi, vendorApi, type Category } from "../../api/admin";
import { departments } from "../../config/departments";
import { useCan } from "../../components/roles";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Form, Input, Select, Space, Switch, Tooltip, message } from "../../ui";
import { FiArrowDown, FiArrowUp, FiPlus, FiRotateCcw, FiTrash2 } from "react-icons/fi";
import { getAuthError } from "../../api/auth";
import { siteApi, type CategoryPage, type CollectionPage, type CollectionTheme, type CollectionsSettings, type FooterSettings, type NavIcon, type NavigationSettings } from "../../api/operations";
import { ImageInput } from "../../components/ui";

/** A site path or an https link (matches the API). */
const LINK_RULE = { pattern: /^(https:\/\/\S+|\/\S*)$/, message: "A path like /explore or an https:// link" };

/** What the shop shows today when nothing is customised: the starting point for editing. */
const DEFAULT_NAV: NavigationSettings["links"] = [
  { label: "Home", href: "/", icon: "home" },
  { label: "New Arrivals", href: "/more/newarivals", icon: "zap" },
  { label: "Top Selling", href: "/more/topselling", icon: "trending" },
  { label: "Featured", href: "/explore?featured=1", icon: "star" },
  { label: "Blogs", href: "/blogs", icon: "book" },
];
const DEFAULT_FOOTER: FooterSettings["columns"] = [
  { title: "Shop", links: [{ label: "Explore products", href: "/explore" }, { label: "All stores", href: "/stores" }, { label: "Categories", href: "/more/category" }, { label: "New arrivals", href: "/more/newarivals" }, { label: "Top selling", href: "/more/topselling" }] },
  { title: "Help", links: [{ label: "Help & FAQ", href: "/faq" }, { label: "Contact us", href: "/contact-us" }, { label: "About us", href: "/about-us" }, { label: "Blog", href: "/blogs" }] },
  { title: "Policies", links: [{ label: "Shipping policy", href: "/shipping-policy" }, { label: "Return & refund", href: "/return-refund-policy" }, { label: "Cancellation policy", href: "/cancellation-policy" }, { label: "Privacy policy", href: "/privacy-policy" }, { label: "Terms & conditions", href: "/terms-and-conditions" }] },
];
const DEFAULT_PROMISES = [
  { title: "Doorstep delivery", text: "Tracked shipping on every order" },
  { title: "Secure payments", text: "Protected online payments" },
  { title: "Clear returns", text: "Simple return & refund policy" },
];
const ICONS: { value: NavIcon; label: string }[] = [
  { value: "none", label: "No icon" }, { value: "home", label: "Home" }, { value: "zap", label: "Lightning" }, { value: "trending", label: "Trending" }, { value: "star", label: "Star" },
  { value: "book", label: "Book" }, { value: "tag", label: "Tag" }, { value: "gift", label: "Gift" }, { value: "heart", label: "Heart" }, { value: "percent", label: "Percent" }, { value: "grid", label: "Grid" }, { value: "store", label: "Store" },
];
/** Same gradients as the storefront's collection pages. */
const THEMES: Record<CollectionTheme, { label: string; css: string }> = {
  sunset: { label: "Sunset", css: "linear-gradient(135deg,#f97316,#db2777)" },
  ocean: { label: "Ocean", css: "linear-gradient(135deg,#0ea5e9,#4f46e5)" },
  forest: { label: "Forest", css: "linear-gradient(135deg,#16a34a,#0f766e)" },
  berry: { label: "Berry", css: "linear-gradient(135deg,#a21caf,#e11d48)" },
  midnight: { label: "Midnight", css: "linear-gradient(135deg,#0f172a,#334155)" },
  gold: { label: "Gold", css: "linear-gradient(135deg,#d97706,#ca8a04)" },
};

function useSave<T>(fn: (v: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => { message.success("Saved. The shop updates within a minute."); client.invalidateQueries({ queryKey: ["site-settings"] }); }, onError: (e) => message.error(getAuthError(e)) });
}

const RowTools = ({ index, count, move, remove }: { index: number; count: number; move: (a: number, b: number) => void; remove: (i: number) => void }) => <>
  <Tooltip title="Move up"><Button icon={<FiArrowUp />} disabled={index === 0} onClick={() => move(index, index - 1)} /></Tooltip>
  <Tooltip title="Move down"><Button icon={<FiArrowDown />} disabled={index === count - 1} onClick={() => move(index, index + 1)} /></Tooltip>
  <Tooltip title="Remove"><Button danger icon={<FiTrash2 />} onClick={() => remove(index)} /></Tooltip>
</>;

/** Header links shown in the shop's navigation bar and phone menu. */
export function NavigationEditor({ value }: { value: NavigationSettings }) {
  const [form] = Form.useForm<NavigationSettings>();
  const save = useSave(siteApi.saveNavigation);
  useEffect(() => { form.setFieldsValue({ ...value, links: value.links?.length ? value.links : DEFAULT_NAV }); }, [value, form]);
  return <article className="panel" style={{ padding: 20 }}>
    {!value.links?.length && <Alert className="page-alert" type="info" showIcon message="The shop uses its built-in links" description="These are the links shoppers see today. Edit and save to take control of the menu." />}
    <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate({ ...v, links: v.links.map((l) => ({ ...l, icon: l.icon ?? "none", highlight: Boolean(l.highlight) })) })}>
      <h4 style={{ marginTop: 0 }}>Menu links <small className="modal-copy">(up to 10, in this order)</small></h4>
      <Form.List name="links">
        {(fields, { add, remove, move }) => <>
          {fields.map(({ key, name }) => <div className="link-row" key={key}>
            <Form.Item name={[name, "label"]} rules={[{ required: true, max: 30 }]}><Input placeholder="Label" maxLength={30} /></Form.Item>
            <Form.Item name={[name, "href"]} rules={[{ required: true }, LINK_RULE]}><Input placeholder="/explore?category=…" /></Form.Item>
            <Form.Item name={[name, "icon"]} initialValue="none"><Select style={{ width: 120 }} options={ICONS} /></Form.Item>
            <Tooltip title="Highlight as a coloured pill (sales, festive offers)"><Form.Item name={[name, "highlight"]} valuePropName="checked"><Switch checkedChildren="Hot" unCheckedChildren="Hot" /></Form.Item></Tooltip>
            <Space.Compact><RowTools index={name} count={fields.length} move={move} remove={remove} /></Space.Compact>
          </div>)}
          <Space wrap>
            <Button icon={<FiPlus />} disabled={fields.length >= 10} onClick={() => add({ label: "", href: "/", icon: "none" })}>Add link</Button>
            <Button icon={<FiRotateCcw />} onClick={() => form.setFieldValue("links", DEFAULT_NAV)}>Reset to default links</Button>
          </Space>
        </>}
      </Form.List>
      <h4>Also show</h4>
      <Space size="large" wrap>
        <Form.Item name="showCategoryMenu" label="“All categories” menu" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item name="showTopCategories" label="Top 3 categories (wide screens)" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item name="showSellerLink" label="“Become a seller”" valuePropName="checked"><Switch /></Form.Item>
      </Space>
      <div><Button type="primary" htmlType="submit" loading={save.isPending}>Save navigation</Button></div>
    </Form>
  </article>;
}

/** Footer columns, the promise strip, texts and which blocks appear. */
export function FooterEditor({ value }: { value: FooterSettings }) {
  const [form] = Form.useForm<FooterSettings>();
  const save = useSave(siteApi.saveFooter);
  useEffect(() => { form.setFieldsValue({ ...value, columns: value.columns?.length ? value.columns : DEFAULT_FOOTER, promises: value.promises?.length ? value.promises : DEFAULT_PROMISES }); }, [value, form]);
  return <article className="panel" style={{ padding: 20 }}>
    {!value.columns?.length && <Alert className="page-alert" type="info" showIcon message="The shop uses its built-in footer" description="These are the columns shoppers see today. Edit and save to take control of the footer." />}
    <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate({ ...v, about: v.about?.trim() || undefined, bottomText: v.bottomText?.trim() || undefined })}>
      <h4 style={{ marginTop: 0 }}>Link columns <small className="modal-copy">(up to 4 columns, 10 links each)</small></h4>
      <Form.List name="columns">
        {(columns, { add, remove, move }) => <>
          {columns.map(({ key, name }) => <div className="footer-column-card" key={key}>
            <Space style={{ width: "100%", justifyContent: "space-between" }} align="start">
              <Form.Item name={[name, "title"]} label="Column title" rules={[{ required: true, max: 30 }]}><Input maxLength={30} style={{ minWidth: 220 }} /></Form.Item>
              <Space.Compact><RowTools index={name} count={columns.length} move={move} remove={remove} /></Space.Compact>
            </Space>
            <Form.List name={[name, "links"]}>
              {(links, op) => <>
                {links.map((l) => <div className="link-row" key={l.key} style={{ gridTemplateColumns: "1fr 1.4fr auto" }}>
                  <Form.Item name={[l.name, "label"]} rules={[{ required: true, max: 40 }]}><Input placeholder="Label" maxLength={40} /></Form.Item>
                  <Form.Item name={[l.name, "href"]} rules={[{ required: true }, LINK_RULE]}><Input placeholder="/faq" /></Form.Item>
                  <Space.Compact><RowTools index={l.name} count={links.length} move={op.move} remove={op.remove} /></Space.Compact>
                </div>)}
                <Button size="small" icon={<FiPlus />} disabled={links.length >= 10} onClick={() => op.add({ label: "", href: "/" })}>Add link</Button>
              </>}
            </Form.List>
          </div>)}
          <Space wrap>
            <Button icon={<FiPlus />} disabled={columns.length >= 4} onClick={() => add({ title: "", links: [] })}>Add column</Button>
            <Button icon={<FiRotateCcw />} onClick={() => form.setFieldValue("columns", DEFAULT_FOOTER)}>Reset to default columns</Button>
          </Space>
        </>}
      </Form.List>

      <h4>Promise strip <small className="modal-copy">(above the footer, up to 4; remove all to hide it)</small></h4>
      <Form.List name="promises">
        {(rows, { add, remove, move }) => <>
          {rows.map(({ key, name }) => <div className="link-row" key={key} style={{ gridTemplateColumns: "1fr 1.4fr auto" }}>
            <Form.Item name={[name, "title"]} rules={[{ required: true, max: 40 }]}><Input placeholder="Title" maxLength={40} /></Form.Item>
            <Form.Item name={[name, "text"]} rules={[{ max: 80 }]}><Input placeholder="Short line" maxLength={80} /></Form.Item>
            <Space.Compact><RowTools index={name} count={rows.length} move={move} remove={remove} /></Space.Compact>
          </div>)}
          <Button size="small" icon={<FiPlus />} disabled={rows.length >= 4} onClick={() => add({ title: "", text: "" })}>Add promise</Button>
        </>}
      </Form.List>

      <h4>Texts</h4>
      <Form.Item name="about" label="About text (under the logo)" extra="Empty: the tagline from Store details."><Input.TextArea rows={2} maxLength={300} showCount /></Form.Item>
      <Form.Item name="bottomText" label="Bottom line (next to the copyright)"><Input maxLength={120} placeholder="Made with care for independent sellers." /></Form.Item>
      <h4>Show</h4>
      <Space size="large" wrap>
        <Form.Item name="showContact" label="Support email & phone" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item name="showSocial" label="Social links" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item name="showNewsletter" label="Newsletter sign-up" valuePropName="checked"><Switch /></Form.Item>
        <Form.Item name="showPages" label="Published pages (in column 2)" valuePropName="checked"><Switch /></Form.Item>
      </Space>
      <div><Button type="primary" htmlType="submit" loading={save.isPending}>Save footer</Button></div>
    </Form>
  </article>;
}

function ThemePicker({ value, onChange }: { value?: CollectionTheme; onChange?: (v: CollectionTheme) => void }) {
  return <div className="theme-swatches" role="radiogroup">
    {(Object.keys(THEMES) as CollectionTheme[]).map((t) => <button key={t} type="button" role="radio" aria-checked={value === t} className={`theme-swatch ${value === t ? "on" : ""}`} style={{ background: THEMES[t].css }} onClick={() => onChange?.(t)}>{THEMES[t].label}</button>)}
  </div>;
}

function CollectionFields({ name, label, defaults }: { name: "newArrivals" | "bestSellers"; label: string; defaults: { title: string; subtitle: string } }) {
  const theme = Form.useWatch([name, "theme"]) as CollectionTheme | undefined;
  const title = Form.useWatch([name, "title"]) as string | undefined;
  const subtitle = Form.useWatch([name, "subtitle"]) as string | undefined;
  return <div className="footer-column-card">
    <h4 style={{ marginTop: 0 }}>{label}</h4>
    <div style={{ background: THEMES[theme ?? "sunset"].css, color: "#fff", borderRadius: 12, padding: "18px 20px", marginBottom: 14 }}>
      <strong style={{ fontSize: 20, display: "block" }}>{title || defaults.title}</strong><span style={{ opacity: 0.85 }}>{subtitle || defaults.subtitle}</span>
    </div>
    <Form.Item name={[name, "theme"]} label="Theme"><ThemePicker /></Form.Item>
    <div className="form-grid">
      <Form.Item name={[name, "title"]} label="Title"><Input maxLength={60} placeholder={defaults.title} /></Form.Item>
      <Form.Item name={[name, "subtitle"]} label="Subtitle"><Input maxLength={160} placeholder={defaults.subtitle} /></Form.Item>
    </div>
    <Form.Item name={[name, "imageUrl"]} label="Hero image (optional)" extra="Shown on the right of the header on wide screens."><ImageInput folder="banners" /></Form.Item>
    <Form.Item name={[name, "spotlight"]} label="Top-3 spotlight" valuePropName="checked"><Switch /></Form.Item>
  </div>;
}

type CategoryBranch = Pick<Category, "id" | "name"> & { children?: CategoryBranch[] };

function treeOptions(nodes: CategoryBranch[], prefix = ""): { value: string; label: string }[] {
  return nodes.flatMap(node => [
    { value: node.id, label: prefix + node.name },
    ...treeOptions(node.children ?? [], prefix + node.name + " / "),
  ]);
}

function CategoryThemes({ value = [], onChange, uploading, onBusy }: {
  value?: CategoryPage[];
  onChange?: (pages: CategoryPage[]) => void;
  uploading: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const [params] = useSearchParams();
  const [key, setKey] = useState(params.get("category") || "directory");
  const canList = useCan("products.view");
  const categories = useQuery({
    queryKey: ["theme-categories", canList],
    queryFn: async () => {
      if (!canList) return treeOptions(await vendorApi.categories());
      const all = await adminApi.categories.list();
      const byId = new Map(all.map(c => [c.id, c.name]));
      return all.map(c => ({ value: c.id, label: c.parentId ? `${byId.get(c.parentId) ?? "Category"} / ${c.name}` : c.name }));
    },
  });
  const options = [
    { value: "directory", label: "Categories" },
    ...(categories.data ?? []),
    ...[{ value: "products", label: "All products" }, { value: "services", label: "Local services" }, ...departments]
      .map(d => ({ value: "department:" + d.value, label: "Department / " + d.label })),
  ];
  const selected = options.find(o => o.value === key);
  const page = value.find(p => p.key === key);
  const change = (patch?: Partial<CategoryPage>) => {
    const rest = value.filter(p => p.key !== key);
    onChange?.(patch ? [...rest, { theme: "ocean", ...page, ...patch, key }] : rest);
  };
  const title = selected?.label.split(" / ").pop();
  const subtitle = key === "directory" ? "Browse everything our sellers offer" : "";
  return <section className="footer-column-card">
    <h3>Category page themes</h3>
    <p>Choose a page, then pick a theme to customize its header. Save pages to publish all changes.</p>
    <Select disabled={uploading} aria-label="Category page" style={{ width: "100%" }} showSearch optionFilterProp="label" value={key} onChange={setKey}
      options={options.map(o => ({ ...o, label: o.label + (value.some(p => p.key === o.value) ? " · Customized" : "") }))} />
    {categories.isError && <Alert type="error" message="Could not load categories" action={<Button onClick={() => categories.refetch()}>Retry</Button>} />}
    {selected ? <>
      <div style={{ background: page ? "linear-gradient(90deg,#0005,#0001)," + THEMES[page.theme].css : "#1e293b", color: "white", borderRadius: 14, padding: 24, margin: "18px 0", display: "flex", alignItems: "center", gap: 16 }}>
        <div style={{ flex: 1, overflowWrap: "anywhere" }}>
          <strong style={{ display: "block", fontSize: 24 }}>{page?.title?.trim() || title}</strong>
          {page?.subtitle?.trim() || subtitle}
        </div>
        {page?.imageUrl && <img alt="" src={page.imageUrl} style={{ width: "32%", height: 104, borderRadius: 10, objectFit: "cover" }} />}
      </div>
      <fieldset disabled={uploading} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <ThemePicker value={page?.theme} onChange={theme => change({ theme })} />
      {page ? <div key={key} style={{ marginTop: 16 }}>
        <div className="form-grid">
          <Form.Item label="Page title"><Input value={page.title ?? ""} maxLength={60} placeholder={title} onChange={e => change({ title: e.target.value })} /></Form.Item>
          <Form.Item label="Subtitle"><Input value={page.subtitle ?? ""} maxLength={160} placeholder={subtitle || "Optional"} onChange={e => change({ subtitle: e.target.value })} /></Form.Item>
        </div>
        <Form.Item label="Header image (optional)" extra="Shown on wide screens."><ImageInput folder="banners" onBusy={onBusy} value={page.imageUrl} onChange={url => change({ imageUrl: typeof url === "string" ? url : undefined })} /></Form.Item>
        <Button icon={<FiRotateCcw />} onClick={() => change()}>Restore default header</Button>
      </div> : <p>Using the default header.</p>}
      </fieldset>
    </> : <p>{categories.isLoading ? "Loading categories…" : "Select an available category."}</p>}
  </section>;
}

export function CollectionsEditor({ value }: { value: CollectionsSettings }) {
  const [form] = Form.useForm<CollectionsSettings>();
  const save = useSave(siteApi.saveCollections);
  const [uploading, setUploading] = useState(false);
  useEffect(() => { form.setFieldsValue(value); }, [value, form]);
  const clean = (p: CollectionPage): CollectionPage => ({ theme: p.theme, spotlight: Boolean(p.spotlight), ...(p.title?.trim() ? { title: p.title.trim() } : {}), ...(p.subtitle?.trim() ? { subtitle: p.subtitle.trim() } : {}), ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}) });
  return <article className="panel" style={{ padding: 20 }}>
    <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => !uploading && save.mutate({ categoryPages: v.categoryPages ?? [], newArrivals: clean(v.newArrivals), bestSellers: clean(v.bestSellers) })}>
      <Form.Item name="categoryPages"><CategoryThemes uploading={uploading} onBusy={setUploading} /></Form.Item>
      <div className="form-grid">
        <CollectionFields name="newArrivals" label="New arrivals page (/more/newarivals)" defaults={{ title: "New arrivals", subtitle: "Fresh from our sellers this week" }} />
        <CollectionFields name="bestSellers" label="Best sellers page (/more/topselling)" defaults={{ title: "Best sellers", subtitle: "What shoppers are buying most" }} />
      </div>
      <Button type="primary" htmlType="submit" disabled={uploading} loading={save.isPending}>Save pages</Button>
    </Form>
  </article>;
}

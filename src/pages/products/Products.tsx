import { departmentName, isService, products, services } from "../../config/departments";
import { useDeferredValue, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Avatar, Button, Dropdown, Input, Modal, Select, Space, Table, Tag, Tooltip, TreeSelect, message } from "../../ui";
import { FiAlertTriangle, FiBox, FiCheck, FiCheckCircle, FiClock, FiDownload, FiMoreHorizontal, FiPlus, FiSearch, FiShoppingBag, FiTrendingDown } from "react-icons/fi";
import { useSearchParams } from "react-router-dom";
import { fetchAll } from "../../helper/csv";
import { adminApi, dateLabel, exportCsv, money, vendorApi, type Category, type Product, type ProductSort, type ProductStatus } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { PageHero, QueryView, StatusTag } from "../../components/ui";
import { useCan, useIsVendor } from "../../components/roles";
import VendorPicker from "../../components/VendorPicker";
import Studio from "./studio/Studio";
import type { Assignment } from "./studio/outfit";
import ProductEditor from "./ProductEditor";
import ProductDrawer from "./ProductDrawer";
import { FLAGS, LOW_STOCK, maxDiscount, shopUrl, stockOf, stockState, waitingFor } from "./productHelpers";

type TabKey = "all" | ProductStatus;
const TABS: { key: TabKey; label: string; hint: string; seller: string }[] = [
  { key: "pending_review", label: "Awaiting review", hint: "Sellers are waiting on you", seller: "With the marketplace team" },
  { key: "active", label: "Live", hint: "Buyable in the shop", seller: "Buyable in the shop" },
  { key: "rejected", label: "Changes requested", hint: "Sent back to the seller", seller: "Fix and resubmit these" },
  { key: "draft", label: "Drafts", hint: "Not submitted yet", seller: "Not submitted yet" },
  { key: "archived", label: "Archived", hint: "Removed by the seller", seller: "Removed from the shop" },
  { key: "all", label: "All products", hint: "Every listing", seller: "Every listing" },
];
const SORTS: { value: ProductSort; label: string }[] = [
  { value: "updated", label: "Recently changed" }, { value: "waiting", label: "Waiting longest" }, { value: "newest", label: "Newest listings" },
  { value: "best_selling", label: "Best selling" }, { value: "rating", label: "Top rated" }, { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" }, { value: "name", label: "Name A–Z" },
];
// One-click reasons; the seller sees the text on the listing and fixes it.
const REASONS = [
  "Photos are missing, blurry or not of the actual product",
  "Description is incomplete or makes claims we can't verify",
  "Price or MRP looks wrong",
  "Listed in the wrong category",
  "This product isn't allowed on the marketplace",
];

type TreeNode = { value: string; title: string; children: TreeNode[] };
const flatTree = (flat: Category[], parent: string | null = null): TreeNode[] => flat.filter((c) => c.parentId === parent).sort((a, b) => a.position - b.position).map((c) => ({ value: c.id, title: c.name, children: flatTree(flat, c.id) }));
type Nested = Pick<Category, "id" | "name"> & { children?: Nested[] };
const nestedTree = (nodes: Nested[]): TreeNode[] => nodes.map((n) => ({ value: n.id, title: n.name, children: nestedTree(n.children ?? []) }));

export default function Products() {
  const client = useQueryClient(); const vendor = useIsVendor(); const canManage = useCan("products.moderate");
  const [params, setParams] = useSearchParams();
  const setParam = (key: string, value?: string | null) => { if (value) params.set(key, value); else params.delete(key); setParams(params, { replace: true }); };
  const department = params.get("department") ?? "";
  const serviceView = department === "services" || isService(department);
  const [initialDepartment, setInitialDepartment] = useState<string>();
  const vendorFilter = vendor ? null : params.get("vendor");
  const status = (params.get("status") as TabKey) || (vendor || vendorFilter ? "all" : "pending_review");
  const stock = params.get("stock") as "out" | "low" | null;
  const open = params.get("id");

  const [search, setSearch] = useState(params.get("search") ?? ""); const term = useDeferredValue(search);
  const [categoryId, setCategoryId] = useState<string>(); const [flag, setFlag] = useState<string>();
  const [sort, setSort] = useState<ProductSort>(status === "pending_review" ? "waiting" : "updated");
  const [page, setPage] = useState(1); const [selected, setSelected] = useState<string[]>([]);
  const [rejecting, setRejecting] = useState<Product | null>(null); const [reason, setReason] = useState("");
  const [editing, setEditing] = useState<string | "new" | null>(() => (vendor && params.get("new") ? "new" : null));
  const [studio, setStudio] = useState(false);
  const [assignment, setAssignment] = useState<Assignment>();
  const [exporting, setExporting] = useState(false);
  /** Every product matching the current filters (not just this page). */
  const exportAll = async () => {
    setExporting(true);
    try {
      const { page: _p, limit: _l, ...filters } = query_;
      const all = await fetchAll((page, limit) => (vendor ? vendorApi.products.list({ ...filters, page, limit }) : adminApi.products.list({ ...filters, page, limit })));
      if (!all.length) { message.info("No listings match these filters"); return; }
      exportCsv(`listings-${new Date().toISOString().slice(0, 10)}.csv`, all.map((p) => ({ name: p.name, department: departmentName(p.specs?.market_department), area: p.specs?.service_area, sku: isService(p.specs?.market_department) ? "" : p.variants.map((v) => v.sku).join(" "), seller: p.vendor?.storeName, category: p.category?.name, brand: p.brand, status: p.status, fromPrice: isService(p.specs?.market_department) ? "" : p.minPrice / 100, stock: isService(p.specs?.market_department) ? "" : stockOf(p), sold: isService(p.specs?.market_department) ? "" : p.soldCount, rating: p.ratingAvg, reviews: p.ratingCount, gst: p.taxRate, featured: p.isFeatured, updated: p.updatedAt })));
      message.success(`${all.length} products exported`);
    } catch (e) { onError(e); } finally { setExporting(false); }
  };

  const stats = useQuery({ queryKey: ["product-stats", vendor], queryFn: vendor ? vendorApi.products.stats : adminApi.products.stats });
  const categories = useQuery({ queryKey: ["product-category-tree", vendor], queryFn: async () => (vendor ? nestedTree(await vendorApi.categories()) : flatTree(await adminApi.categories.list())), staleTime: 5 * 60_000 });
  const query_ = { ...(department ? { department } : {}), page, limit: 10, sort, ...(term ? { search: term } : {}), ...(status !== "all" ? { status } : {}), ...(vendorFilter ? { vendorId: vendorFilter } : {}), ...(categoryId ? { categoryId } : {}), ...(stock ? { stock } : {}), ...(flag ? { flag } : {}) };
  const query = useQuery({ queryKey: ["products", vendor, query_], queryFn: () => (vendor ? vendorApi.products.list(query_) : adminApi.products.list(query_)) });
  const refresh = () => ["products", "product", "vendor-product", "vendor-catalog-values", "product-stats", "dashboard", "vendor-summary"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const onError = (e: unknown) => message.error(getAuthError(e));

  const approve = useMutation({ mutationFn: (p: Product) => adminApi.products.approve(p.id), onSuccess: (p) => { message.success(`${p.name} is live`); refresh(); }, onError });
  const reject = useMutation({ mutationFn: () => adminApi.products.reject(rejecting!.id, reason.trim()), onSuccess: () => { message.success("Sent back to the seller"); setRejecting(null); setReason(""); refresh(); }, onError });
  const archive = useMutation({ mutationFn: (p: Product) => vendorApi.products.archive(p.id), onSuccess: () => { message.success("Product archived"); refresh(); }, onError });
  const bulkApprove = useMutation({
    mutationFn: async (ids: string[]) => {
      const results = await Promise.allSettled(ids.map((id) => adminApi.products.approve(id)));
      return { ok: results.filter((r) => r.status === "fulfilled").length, failed: results.filter((r) => r.status === "rejected").length };
    },
    onSuccess: ({ ok, failed }) => { message[failed ? "warning" : "success"](`${ok} product${ok === 1 ? "" : "s"} published${failed ? `, ${failed} failed` : ""}`); setSelected([]); refresh(); },
  });
  const confirmArchive = (p: Product) => Modal.confirm({ title: `Archive ${p.name}?`, content: "It is removed from the shop. Past orders are not affected.", okText: "Archive", okButtonProps: { danger: true }, onOk: () => archive.mutateAsync(p) });

  const s = stats.data;
  const chooseDepartment = (value: string) => {
    params.delete("stock");
    setParam("department", value);
    setCategoryId(undefined);
    setFlag(undefined);
    if (sort.startsWith("price")) setSort("updated");
    setPage(1);
    setSelected([]);
  };
  const pickTab = (key: TabKey) => { setParam("status", key); setSort(key === "pending_review" ? "waiting" : "updated"); setPage(1); setSelected([]); };
  const pickStock = (value: "out" | "low") => { const on = stock !== value; if (serviceView) chooseDepartment("products"); setParam("stock", on ? value : null); if (on) setParam("status", "active"); setPage(1); };

  const columns = [
    {
      title: "Listing", render: (_: unknown, p: Product) => (
        <div className="person-cell"><Avatar shape="square" size={44} src={p.images[0]?.url} icon={<FiBox />} />
          <span><strong>{p.name}</strong><small>{[departmentName(p.specs?.market_department), p.category?.name, p.brand].filter((x,i,a) => a.indexOf(x) === i).filter(Boolean).join(" · ") || `${p.variants.length} variant${p.variants.length === 1 ? "" : "s"}`}</small></span>
        </div>
      ),
    },
    ...(!vendor ? [{ title: "Seller", width: 150, render: (_: unknown, p: Product) => (p.vendor ? <a onClick={(e) => { e.stopPropagation(); setParam("vendor", p.vendor!.id); setParam("status", "all"); setPage(1); }}>{p.vendor.storeName}</a> : "—") }] : []),
    { title: "Price", width: 110, align: "right" as const, render: (_: unknown, p: Product) => isService(p.specs?.market_department) ? "By quote" : <span><strong>{money(p.minPrice)}</strong>{maxDiscount(p) > 0 && <><br /><small className="modal-copy">up to {maxDiscount(p)}% off</small></>}</span> },
    {
      title: serviceView ? "Area served" : "Stock / area", width: 140, render: (_: unknown, p: Product) => {
        if (isService(p.specs?.market_department)) return p.specs?.service_area;
        const state = stockState(p); const units = stockOf(p);
        return state === "out" ? <Tag color="red">Out of stock</Tag> : <span>{units} units{state === "low" && <><br /><Tag color="orange">Running low</Tag></>}</span>;
      },
    },
    { title: "Sold", width: 70, render: (_: unknown, p: Product) => isService(p.specs?.market_department) ? "—" : p.soldCount },
    { title: "Rating", width: 95, render: (_: unknown, p: Product) => (p.ratingCount ? <span>{Number(p.ratingAvg).toFixed(1)} ★<br /><small className="modal-copy">{p.ratingCount} review{p.ratingCount === 1 ? "" : "s"}</small></span> : <span className="modal-copy">—</span>) },
    ...(!vendor && !serviceView && status === "active" ? [{ title: "Placement", width: 130, render: (_: unknown, p: Product) => <Space size={2} wrap>{FLAGS.filter(([k]) => p[k]).map(([k, label]) => <Tag key={k} color="blue">{label}</Tag>)}</Space> }] : []),
    { title: status === "pending_review" ? "Waiting" : "Changed", width: 110, render: (_: unknown, p: Product) => (status === "pending_review" ? waitingFor(p.updatedAt) : dateLabel(p.updatedAt)) },
    { title: "Status", width: 135, render: (_: unknown, p: Product) => (p.status === "rejected" && p.rejectionReason ? <Tooltip title={p.rejectionReason}><span><StatusTag value={p.status} /></span></Tooltip> : <StatusTag value={p.status} />) },
    {
      title: "", width: 55, render: (_: unknown, p: Product) => (
        <span onClick={(e) => e.stopPropagation()}>
          <Dropdown trigger={["click"]} menu={{ items: [
            { key: "view", label: "Open details", onClick: () => setParam("id", p.id) },
            ...(p.status === "active" && shopUrl(p) ? [{ key: "shop", label: "View in shop", onClick: () => window.open(shopUrl(p)!, "_blank") }] : []),
            ...(vendor ? [
              { key: "edit", label: "Edit listing", disabled: p.status === "archived", onClick: () => setEditing(p.id) },
              { key: "archive", label: "Archive", danger: true, disabled: p.status === "archived", onClick: () => confirmArchive(p) },
            ] : canManage ? [
              { type: "divider" as const },
              { key: "approve", label: "Approve & publish", disabled: p.status !== "pending_review", onClick: () => approve.mutate(p) },
              { key: "reject", label: p.status === "active" ? "Take down" : "Reject", danger: true, disabled: p.status !== "pending_review" && p.status !== "active", onClick: () => setRejecting(p) },
            ] : []),
          ] }}><Button type="text" icon={<FiMoreHorizontal />} aria-label="Actions" /></Dropdown>
        </span>
      ),
    },
  ];

  const oldest = s?.oldestPendingAt;
  return (
    <div className="modern-page catalog-page product-page">
      <PageHero kicker="Catalog" title={vendor ? "My listings" : "Products and services"} description={vendor ? "Manage product inventory and local services. Customers contact you in chat for quotes." : "Review new listings, keep the shop stocked, and choose what the storefront features."}>
        {!serviceView && <Button icon={<FiShoppingBag />} onClick={() => setStudio(true)}>Fashion studio</Button>}
        <Button icon={<FiDownload />} loading={exporting} onClick={() => void exportAll()}>Export</Button>
        {vendor && <Button type="primary" icon={<FiPlus />} onClick={() => { setInitialDepartment(!serviceView && departmentName(department) ? department : undefined); setEditing("new"); }}>Add product</Button>}
        {vendor && <Button icon={<FiPlus />} onClick={() => { setInitialDepartment(isService(department) ? department : "other-service"); setEditing("new"); }}>Add service</Button>}
      </PageHero>

      <section className="kpi-row">
        {vendor ? (
          <article className="kpi"><FiCheckCircle /><span><small>Live in the shop</small><strong>{s?.byStatus.active ?? "—"}</strong><em>{s ? `${s.flags.featured} featured by the marketplace` : ""}</em></span></article>
        ) : (
          <article className="kpi"><FiClock /><span><small>Awaiting review</small><strong>{s?.byStatus.pending_review ?? "—"}</strong><em>{oldest ? `Oldest waiting ${waitingFor(oldest)}` : "Queue is clear"}</em></span></article>
        )}
        {vendor ? (
          <article className="kpi"><FiClock /><span><small>Awaiting review</small><strong>{s?.byStatus.pending_review ?? "—"}</strong><em>{s?.byStatus.rejected ? `${s.byStatus.rejected} need changes` : "Nothing sent back"}</em></span></article>
        ) : (
          <article className="kpi"><FiShoppingBag /><span><small>Live in the shop</small><strong>{s?.byStatus.active ?? "—"}</strong><em>{s ? `From ${s.liveStores} store${s.liveStores === 1 ? "" : "s"} · ${s.flags.featured} featured` : ""}</em></span></article>
        )}
        <button type="button" className={`kpi kpi-alert ${stock === "out" ? "active" : ""} ${s?.outOfStock ? "has-work" : ""}`} onClick={() => pickStock("out")}>
          <FiAlertTriangle /><span><small>Out of stock</small><strong>{s?.outOfStock ?? "—"}</strong><em>Live listings nobody can buy</em></span>
        </button>
        <button type="button" className={`kpi kpi-alert ${stock === "low" ? "active" : ""} ${s?.lowStock ? "has-work" : ""}`} onClick={() => pickStock("low")}>
          <FiTrendingDown /><span><small>Running low</small><strong>{s?.lowStock ?? "—"}</strong><em>A variant has {s?.lowStockThreshold ?? LOW_STOCK} or fewer left</em></span>
        </button>
      </section>

      <section className="panel department-picker" aria-label="Listing departments">
        {[{ value: "products", label: "Products", items: products }, { value: "services", label: "Services", items: services }].map(group =>
          <div key={group.value}>
            {[group, ...group.items].map(item => <button type="button" key={item.value} aria-pressed={department === item.value} onClick={() => chooseDepartment(item.value === department ? "" : item.value)}>{item.label}</button>)}
          </div>)}
        {department && <Button size="small" onClick={() => chooseDepartment("")}>Show all listings</Button>}
      </section>
      <section className="status-tabs six" role="tablist">
        {TABS.map((t) => {
          const n = s && !department ? (t.key === "all" ? s.byStatus.total : s.byStatus[t.key]) : undefined;
          const needsWork = (vendor ? t.key === "rejected" : t.key === "pending_review") && n;
          return (
            <button key={t.key} type="button" role="tab" aria-selected={status === t.key} className={`status-tab ${status === t.key ? "active" : ""} ${needsWork ? "attention" : ""}`} onClick={() => pickTab(t.key)}>
              <strong>{n ?? "—"}</strong><span>{t.label}</span><small>{vendor ? t.seller : t.hint}</small>
            </button>
          );
        })}
      </section>

      <article className="panel directory-panel catalog-directory product-directory">
        <div className="table-toolbar wrap">
          <Input prefix={<FiSearch />} placeholder="Search listings…" style={{ flexBasis: 200 }} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} allowClear />
          <TreeSelect allowClear showSearch treeNodeFilterProp="title" treeDefaultExpandAll placeholder="All categories" value={categoryId} onChange={(v) => { setCategoryId(v); setPage(1); }} treeData={categories.data} loading={categories.isLoading} style={{ minWidth: 170 }} popupMatchSelectWidth={260} />
          {!vendor && <VendorPicker status="" allowClear placeholder="All sellers" style={{ minWidth: 180 }} value={vendorFilter} onChange={(id) => { setParam("vendor", id); setPage(1); }} />}
          {!serviceView && <Select allowClear placeholder="Any stock" value={stock ?? undefined} onChange={(v) => { setParam("stock", v); setPage(1); }} style={{ minWidth: 130 }} options={[{ value: "out", label: "Out of stock" }, { value: "low", label: "Running low" }]} />}
          {!vendor && !serviceView && <Select allowClear placeholder="Any placement" value={flag} onChange={(v) => { setFlag(v); setPage(1); }} style={{ minWidth: 140 }} options={[{ value: "featured", label: "Featured" }, { value: "new_arrival", label: "New arrival" }, { value: "popular", label: "Top selling" }, { value: "best_deal", label: "Best deal" }]} />}
          <Select value={sort} onChange={(v) => { setSort(v); setPage(1); }} options={serviceView ? SORTS.filter(s => !s.value.startsWith("price")) : SORTS} style={{ minWidth: 165 }} aria-label="Sort" />
          {canManage && selected.length > 0 && <Button type="primary" icon={<FiCheck />} loading={bulkApprove.isPending} onClick={() => Modal.confirm({ title: `Publish ${selected.length} listing${selected.length === 1 ? "" : "s"}?`, content: "They go live in the shop straight away.", okText: "Approve & publish", onOk: () => bulkApprove.mutateAsync(selected) })}>Approve {selected.length} selected</Button>}
        </div>
        <QueryView query={query} label="listings">
          <Table rowKey="id" rowClassName="clickable-row" columns={columns} dataSource={query.data?.items} loading={query.isFetching} scroll={{ x: vendor ? 900 : 1060 }}
            rowSelection={canManage && status === "pending_review" ? { selectedRowKeys: selected, onChange: (keys) => setSelected(keys as string[]) } : undefined}
            onRow={(p) => ({ onClick: () => setParam("id", p.id) })}
            locale={{ emptyText: status === "pending_review" && !vendor ? "Nothing waiting for review — nice work." : vendor && status === "all" && !term ? "No listings here yet. Add a product or service." : "No listings match these filters" }}
            pagination={{ current: page, pageSize: 10, total: query.data?.total, showSizeChanger: false, onChange: setPage, showTotal: (t) => `${t} listings` }} />
        </QueryView>
      </article>

      {studio && <Studio vendor={vendor} close={() => setStudio(false)} edit={choice => {
        setStudio(false);
        setAssignment(choice);
        setEditing(choice.id);
      }} />}
      <ProductDrawer productId={open} initial={query.data?.items.find((p) => p.id === open)} onClose={() => setParam("id", null)}
        actions={{ onApprove: (p) => approve.mutate(p), approving: approve.isPending, onReject: setRejecting, onEdit: (id) => { setParam("id", null); setEditing(id); }, onArchive: confirmArchive }} />

      <Modal open={Boolean(rejecting)} title={`${rejecting?.status === "active" ? "Take down" : "Reject"} ${rejecting?.name ?? "product"}?`} okText={rejecting?.status === "active" ? "Take down" : "Reject product"}
        okButtonProps={{ danger: true, loading: reject.isPending, disabled: reason.trim().length < 3 }} onCancel={() => { setRejecting(null); setReason(""); }} onOk={() => reject.mutate()}>
        <p className="modal-copy">{rejecting?.status === "active" ? "It disappears from the shop straight away. " : ""}The seller sees this reason on the listing, can fix it and resubmit. The decision is recorded in the audit log.</p>
        <Space wrap style={{ marginBottom: 10 }}>{REASONS.map((r) => <Tag key={r} className="clickable-row" color={reason === r ? "orange" : undefined} onClick={() => setReason(r)}>{r}</Tag>)}</Space>
        <Input.TextArea rows={4} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What needs to change?" maxLength={500} showCount />
      </Modal>

      {vendor && <ProductEditor initialDepartment={initialDepartment} productId={editing} assignment={assignment} onClose={() => { setEditing(null); setAssignment(undefined); setParam("new", null); }} onSaved={() => { setEditing(null); setAssignment(undefined); setParam("new", null); refresh(); }} />}
    </div>
  );
}

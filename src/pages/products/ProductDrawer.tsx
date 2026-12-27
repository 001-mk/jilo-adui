import { departmentName, isService } from "../../config/departments";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Descriptions, Drawer, Image, InputNumber, Rate, Skeleton, Space, Switch, Table, Tag, Tooltip, message } from "../../ui";
import { FiAlertCircle, FiCheckCircle, FiCopy, FiEdit2, FiExternalLink, FiSave } from "react-icons/fi";
import { Link } from "react-router-dom";
import { adminApi, dateLabel, money, vendorApi, vendorPortalApi, type DuplicateMatch, type Product, type Variant } from "../../api/admin";
import { FLAGS, LOW_STOCK, discountOf, liveVariants, maxDiscount, reviewChecks, shopUrl, stockOf, waitingFor, type Flag } from "./productHelpers";
import { apiGet, apiPost, getAuthError } from "../../api/auth";
import { StatusTag } from "../../components/ui";
import { FashionReview } from "./FashionDetails";
import { useCan, useIsVendor } from "../../components/roles";

type Actions = { onApprove: (p: Product) => void; approving: boolean; onReject: (p: Product) => void; onEdit: (id: string) => void; onArchive: (p: Product) => void };

/** Product details for moderators (approve / reject / storefront placement) and sellers (stock, edit, archive). */
export default function ProductDrawer({ productId, initial, onClose, actions }: { productId: string | null; initial?: Product; onClose: () => void; actions: Actions }) {
  const vendor = useIsVendor(); const canManage = useCan("products.moderate"); const client = useQueryClient();
  const query = useQuery({ queryKey: ["product", vendor, productId], queryFn: () => (vendor ? vendorApi.products.get(productId!) : adminApi.products.get(productId!)), enabled: Boolean(productId), placeholderData: initial?.id === productId ? initial : undefined });
  const p = query.data;
  const [stock, setStock] = useState<Record<string, number>>({});
  useEffect(() => setStock({}), [productId, p?.updatedAt]);
  const refresh = () => ["products", "product", "product-stats", "dashboard"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const onError = (e: unknown) => message.error(getAuthError(e));
  const flags = useMutation({ mutationFn: (f: Partial<Record<Flag, boolean>>) => adminApi.products.flags(p!.id, f), onSuccess: refresh, onError });
  const saveStock = useMutation({ mutationFn: () => vendorPortalApi.setStock(p!.id, Object.entries(stock).map(([sku, n]) => ({ sku, stock: n }))), onSuccess: () => { message.success("Stock updated"); refresh(); }, onError });

  const url = p ? shopUrl(p) : null;
  const service = isService(p?.specs?.market_department);
  const dirty = Object.keys(stock).length > 0;
  const canEditStock = vendor && p?.status !== "archived";

  return (
    <Drawer size={720} open={Boolean(productId)} onClose={onClose} title={p?.name ?? "Product"} extra={p && <Space>{url && p.status === "active" && <><Tooltip title="Copy the shareable product link"><Button icon={<FiCopy />} aria-label="Copy product link" onClick={() => navigator.clipboard.writeText(url).then(() => message.success("Product link copied"), () => message.error("Couldn't copy, select the link from the shop page instead"))} /></Tooltip><Button icon={<FiExternalLink />} href={url} target="_blank">View in shop</Button></>}<StatusTag value={p.status} /></Space>}>
      {!p ? <Skeleton active paragraph={{ rows: 10 }} /> : (
        <Space orientation="vertical" size="large" style={{ width: "100%" }}>
          {p.status === "rejected" && p.rejectionReason && <Alert type="error" showIcon message={vendor ? "Changes requested by the marketplace" : "Rejected"} description={p.rejectionReason} />}
          {p.status === "pending_review" && <Alert type="info" showIcon message={vendor ? "Waiting for marketplace review" : `Waiting for review for ${waitingFor(p.updatedAt)}`} description={vendor ? "You'll be emailed when it's approved or if changes are needed." : undefined} />}

          {service ? <Descriptions column={1} bordered items={[
            { label: "Service", children: departmentName(p.specs?.market_department) },
            { label: "Area served", children: p.specs?.service_area },
            { label: "Availability", children: p.specs?.service_hours || "Ask provider" },
            { label: "Pricing", children: "Request a quote in chat" },
          ]} /> : <section className="metric-grid">
            <div className="metric"><span>Price from</span><strong>{money(p.minPrice)}</strong>{maxDiscount(p) > 0 && <small>Up to {maxDiscount(p)}% below MRP</small>}</div>
            <div className="metric"><span>In stock</span><strong>{stockOf(p)} units</strong><small>{liveVariants(p).filter((v) => v.stock > 0).length} of {liveVariants(p).length} variants available</small></div>
            <div className="metric"><span>Units sold</span><strong>{p.soldCount}</strong></div>
            <div className="metric"><span>Rating</span><strong>{p.ratingCount ? `${Number(p.ratingAvg).toFixed(1)} ★` : "—"}</strong><small>{p.ratingCount ? `${p.ratingCount} review${p.ratingCount === 1 ? "" : "s"}` : "No reviews yet"}</small></div>
          </section>}

          {!vendor && p.status === "pending_review" && (
            <div>
              <h4>Review checklist</h4>
              <div className="checklist">{reviewChecks(p).map((c) => <span key={c.label} className={c.ok ? "done" : undefined}>{c.ok ? <FiCheckCircle /> : <FiAlertCircle />}{c.label}</span>)}</div>
            </div>
          )}

          {p.images.length > 0 && <Image.PreviewGroup><div className="image-input">{p.images.map((img) => <Image key={img.url} src={img.url} alt={img.alt} width={104} height={104} style={{ objectFit: "cover", borderRadius: 10 }} />)}</div></Image.PreviewGroup>}

          {!service && <FashionReview product={p} />}
          <Descriptions column={2} size="small" bordered items={[
            ...(!vendor ? [{ label: "Seller", children: p.vendor ? <Link to={`/vendors?id=${p.vendor.id}`}>{p.vendor.storeName}</Link> : "—" }] : []),
            { label: "Category", children: p.category?.name ?? "—" },
            ...(!service ? [{ label: "Department", children: departmentName(p.specs?.market_department) || "Other product" }, { label: "Brand", children: p.brand || "—" },
            { label: "GST", children: `${p.taxRate}%` }] : []),
            { label: "Rating", children: p.ratingCount ? <Rate disabled allowHalf value={Number(p.ratingAvg)} style={{ fontSize: 14 }} /> : "No reviews" },
            { label: "Listed", children: dateLabel(p.createdAt) },
            { label: "Last changed", children: dateLabel(p.updatedAt, true) },
            { label: "Tags", children: p.tags.length ? p.tags.map((t) => <Tag key={t}>{t}</Tag>) : "—" },
            ...(vendor && !service ? [{ label: "Linked products", children: p.linkedProductIds?.length ? `${p.linkedProductIds.length} linked` : "None — add some in Edit to cross-sell" }] : []),
          ]} />

          {!vendor && !service && (
            <div>
              <h4>Storefront placement</h4>
              {p.status !== "active" && <p className="modal-copy">Only live products can be placed in storefront collections.</p>}
              <div className="flag-row">{FLAGS.map(([key, label, hint]) => <Tooltip key={key} title={hint}><label><Switch size="small" checked={p[key]} disabled={!canManage || p.status !== "active"} loading={flags.isPending && flags.variables?.[key] !== undefined} onChange={(on) => flags.mutate({ [key]: on })} /> {label}</label></Tooltip>)}</div>
            </div>
          )}

          <div><h4>Description</h4>{p.shortDescription && <p><strong>{p.shortDescription}</strong></p>}<p className="pre-wrap">{p.description}</p></div>

          {!service && <div>
            <Space style={{ width: "100%", justifyContent: "space-between" }}>
              <h4>Variants</h4>
              {canEditStock && dirty && <Space><Button size="small" onClick={() => setStock({})}>Undo</Button><Button size="small" type="primary" icon={<FiSave />} loading={saveStock.isPending} onClick={() => saveStock.mutate()}>Save stock</Button></Space>}
            </Space>
            <Table size="small" rowKey="sku" pagination={false} dataSource={p.variants} scroll={{ x: 620 }} columns={[
              { title: "Variant", render: (_: unknown, v: Variant) => <span><strong>{v.title}</strong><br /><small className="modal-copy">{v.sku}</small></span> },
              { title: "Customer pays", align: "right" as const, render: (_: unknown, v: Variant) => money(v.price) },
              { title: "Seller price", align: "right" as const, render: (_: unknown, v: Variant) => (v.vendorPrice !== undefined && v.vendorPrice !== v.price ? <span>{money(v.vendorPrice)}<br /><small className="modal-copy">+{money(v.price - v.vendorPrice)} margin</small></span> : "Same") },
              { title: "MRP", align: "right" as const, render: (_: unknown, v: Variant) => (v.compareAtPrice ? <span>{money(v.compareAtPrice)}{discountOf(v) > 0 && <><br /><small className="modal-copy">{discountOf(v)}% off</small></>}</span> : "—") },
              {
                title: "Stock", width: 120, render: (_: unknown, v: Variant) => canEditStock
                  ? <InputNumber size="small" min={0} max={1_000_000} precision={0} value={stock[v.sku] ?? v.stock} onChange={(n) => setStock((s) => { const next = { ...s }; if (n === null || n === v.stock) delete next[v.sku]; else next[v.sku] = n; return next; })} style={{ width: 90 }} />
                  : <Tag color={v.stock === 0 ? "red" : v.stock <= LOW_STOCK ? "orange" : "green"}>{v.stock}</Tag>,
              },
              { title: "Weight", render: (_: unknown, v: Variant) => (v.weightGrams ? `${v.weightGrams} g` : <Tooltip title="Needed to calculate courier charges"><Tag color="orange">Missing</Tag></Tooltip>) },
              { title: "On sale", render: (_: unknown, v: Variant) => (v.isActive === false ? <Tag>Hidden</Tag> : <Tag color="green">Yes</Tag>) },
            ]} />
          </div>}

          {!vendor && <DuplicatePanel productId={p.id} />}

          {!vendor && canManage && (
            <Space wrap>
              <Button type="primary" disabled={p.status !== "pending_review"} loading={actions.approving} onClick={() => actions.onApprove(p)}>Approve & publish</Button>
              <Button danger disabled={p.status !== "pending_review" && p.status !== "active"} onClick={() => actions.onReject(p)}>{p.status === "active" ? "Take down" : "Reject"}</Button>
            </Space>
          )}
          {vendor && p.status !== "archived" && (
            <Space wrap>
              <Button type="primary" icon={<FiEdit2 />} onClick={() => actions.onEdit(p.id)}>{p.status === "rejected" ? "Fix & resubmit" : p.status === "draft" ? "Finish & submit" : "Edit product"}</Button>
              <Button danger onClick={() => actions.onArchive(p)}>Archive</Button>
            </Space>
          )}
        </Space>
      )}
    </Drawer>
  );
}

const REASON: Record<DuplicateMatch["reason"], [string, string]> = {
  same_barcode: ["Same barcode", "red"],
  same_seller_title: ["Seller listed it twice", "orange"],
  similar_title: ["Similar title, brand or category", "gold"],
};

type GroupMember = { id: string; name: string; slug: string; status: string; minPrice: number; storeName: string };
const groupApi = {
  members: (id: string) => apiGet<{ members: GroupMember[] }>(`/admin/products/${id}/group`),
  link: (id: string, productId: string) => apiPost<{ members: GroupMember[] }>(`/admin/products/${id}/group`, { productId }),
  unlink: (id: string) => apiPost<{ members: GroupMember[] }>(`/admin/products/${id}/ungroup`),
};

/**
 * Listings that may be the same product (advisory), and the product's group: listings from several
 * sellers that are the same item, shown together to shoppers with the best offer first.
 */
function DuplicatePanel({ productId }: { productId: string }) {
  const canManage = useCan("products.moderate");
  const client = useQueryClient();
  const q = useQuery({ queryKey: ["product-duplicates", productId], queryFn: () => adminApi.products.duplicates(productId), staleTime: 60_000 });
  const group = useQuery({ queryKey: ["product-group", productId], queryFn: () => groupApi.members(productId) });
  const done = (data: { members: GroupMember[] }) => { client.setQueryData(["product-group", productId], data); client.invalidateQueries({ queryKey: ["product-group"] }); };
  const link = useMutation({ mutationFn: (other: string) => groupApi.link(productId, other), onSuccess: (d) => { message.success("Grouped: shoppers now see both sellers"); done(d); }, onError: (e) => message.error(getAuthError(e)) });
  const unlink = useMutation({ mutationFn: () => groupApi.unlink(productId), onSuccess: (d) => { message.success("Removed from the group"); done(d); }, onError: (e) => message.error(getAuthError(e)) });
  const members = group.data?.members ?? [];
  const grouped = new Set(members.map((m) => m.id));
  const matches = q.data?.matches ?? [];
  if (q.isLoading) return <Skeleton active paragraph={{ rows: 1 }} />;
  return <>
    {members.length > 1 && <Alert type="success" showIcon message={`Sold by ${members.length} sellers`} description={<>
      <p className="modal-copy" style={{ margin: "4px 0 8px" }}>Shoppers see every seller of this item on each listing, best offer first.</p>
      <Table<GroupMember> size="small" rowKey="id" pagination={false} dataSource={members} columns={[
        { title: "Listing", render: (_, m) => m.id === productId ? <strong>{m.name} (this)</strong> : <Link to={`/product/all_product?id=${m.id}`}>{m.name}</Link> },
        { title: "Seller", dataIndex: "storeName" },
        { title: "From", align: "right", render: (_, m) => money(m.minPrice) },
        { title: "Status", render: (_, m) => <StatusTag value={m.status} /> },
      ]} />
      {canManage && <Button size="small" style={{ marginTop: 8 }} loading={unlink.isPending} onClick={() => unlink.mutate()}>Remove this listing from the group</Button>}
    </>} />}
    {!q.isError && matches.length > 0 && <Alert type={matches.some((m) => m.reason !== "similar_title") ? "warning" : "info"} showIcon icon={<FiAlertCircle />}
      message={`${matches.length} possible duplicate${matches.length > 1 ? "s" : ""}`}
      description={<>
        <p className="modal-copy" style={{ margin: "4px 0 8px" }}>One seller should not list the same item twice: reject or archive the extra listing. When another seller sells the same item, choose <strong>Same item</strong> so shoppers can compare sellers.</p>
        <Table<DuplicateMatch> size="small" rowKey="id" pagination={false} dataSource={matches} columns={[
          { title: "Listing", render: (_, m) => <Link to={`/product/all_product?id=${m.id}`}>{m.name}</Link> },
          { title: "Seller", render: (_, m) => m.sameSeller ? <Tag color="orange">Same seller</Tag> : m.storeName },
          { title: "Why", render: (_, m) => <Tag color={REASON[m.reason][1]}>{REASON[m.reason][0]}</Tag> },
          { title: "Match", align: "right", render: (_, m) => `${Math.round(m.score * 100)}%` },
          { title: "Status", render: (_, m) => <StatusTag value={m.status} /> },
          ...(canManage ? [{ title: "", render: (_: unknown, m: DuplicateMatch) => m.sameSeller || m.status === "archived" ? null : grouped.has(m.id) ? <Tag color="green">Grouped</Tag> : <Button size="small" loading={link.isPending && link.variables === m.id} onClick={() => link.mutate(m.id)}>Same item</Button> }] : []),
        ]} />
      </>} />}
  </>;
}

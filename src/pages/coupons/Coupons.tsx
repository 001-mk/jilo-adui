import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, DatePicker, Empty, Form, Input, InputNumber, Modal, Popconfirm, Radio, Segmented, Space, Switch, Table, Tag, message } from "../../ui";
import dayjs, { type Dayjs } from "dayjs";
import { FiActivity, FiClock, FiCopy, FiEdit2, FiPercent, FiPlus, FiRefreshCw, FiSearch, FiSlash, FiTrash2 } from "react-icons/fi";
import { adminApi, dateLabel, money, type Coupon } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { PageHero, QueryView } from "../../components/ui";
import { toPaise, toRupees, useCan } from "../../components/roles";

type FormValues = { code: string; description?: string; type: Coupon["type"]; value: number; minOrderAmount?: number; maxDiscountAmount?: number; period?: [Dayjs | null, Dayjs | null] | null; usageLimit?: number; perUserLimit?: number; isActive: boolean; isPublic: boolean };
const describe = (c: Coupon) => (c.type === "percentage" ? `${c.value}% off${c.maxDiscountAmount ? ` (max ${money(c.maxDiscountAmount)})` : ""}` : `${money(c.value)} off`);
type CouponState = "live" | "scheduled" | "inactive";
const stateKey = (c: Coupon): CouponState => {
  const now = Date.now();
  if (!c.isActive || (c.endsAt && new Date(c.endsAt).getTime() < now) || (c.usageLimit && c.usedCount >= c.usageLimit)) return "inactive";
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return "scheduled";
  return "live";
};
const state = (c: Coupon) => {
  const now = Date.now();
  if (!c.isActive) return <Tag>Paused</Tag>;
  if (c.endsAt && new Date(c.endsAt).getTime() < now) return <Tag color="red">Expired</Tag>;
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return <Tag color="blue">Scheduled</Tag>;
  if (c.usageLimit && c.usedCount >= c.usageLimit) return <Tag color="red">Used up</Tag>;
  return <Tag color="green">Live</Tag>;
};

/** Easy-to-read random code (no 0/O or 1/I mix-ups). */
const randomCode = (prefix: string) => { const a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return `${prefix}${s}`; };

/** What shoppers get, in one sentence, from the form as it is now. */
function Summary({ store }: { store: boolean }) {
  const form = Form.useFormInstance<FormValues>();
  const v = (Form.useWatch([], form) ?? {}) as Partial<FormValues>;
  if (!v.value) return null;
  const off = v.type === "fixed" ? `₹${v.value} off` : `${v.value}% off${v.maxDiscountAmount ? ` (up to ₹${v.maxDiscountAmount})` : ""}`;
  const min = v.minOrderAmount ? ` on orders of ₹${v.minOrderAmount} or more${store ? " from your store" : ""}` : store ? " on your products" : "";
  const when = v.period?.[1] ? `, until ${v.period[1].format("D MMM YYYY, h:mm a")}` : "";
  const start = v.period?.[0] && v.period[0].isAfter(dayjs()) ? `, from ${v.period[0].format("D MMM YYYY")}` : "";
  const uses = [v.perUserLimit ? `${v.perUserLimit === 1 ? "once" : `${v.perUserLimit} times`} per customer` : "", v.usageLimit ? `${v.usageLimit} uses in total` : ""].filter(Boolean).join(", ");
  return <div className="coupon-summary"><strong>{v.code || "CODE"}</strong>: {off}{min}{start}{when}{uses ? ` · ${uses}` : ""}.{!v.isActive && " (paused)"}{v.isPublic ? " Shown to shoppers." : " Only people you share it with can use it."}</div>;
}

type CouponApi = { list: () => Promise<Coupon[]>; create: (d: Partial<Coupon>) => Promise<Coupon>; update: (id: string, d: Partial<Coupon>) => Promise<Coupon>; remove: (id: string) => Promise<unknown> };
type Copy = { kicker: string; title: string; description: string };

/** Coupon CRUD shared by the platform (admin) and each seller's store. */
export function CouponManager({ api, scope, copy, canManage }: { api: CouponApi; scope: string; copy: Copy; canManage: boolean }) {
  const client = useQueryClient(); const [form] = Form.useForm<FormValues>(); const type = Form.useWatch("type", form);
  const [editing, setEditing] = useState<Coupon | "new" | null>(null);
  const [search, setSearch] = useState(""); const [filter, setFilter] = useState<CouponState | "all">("all");
  const query = useQuery({ queryKey: ["coupons", scope], queryFn: api.list });
  const coupons = query.data ?? [];
  const filtered = useMemo(() => coupons.filter((coupon) => (!search.trim() || `${coupon.code} ${coupon.description ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())) && (filter === "all" || stateKey(coupon) === filter)), [coupons, search, filter]);
  const counts = { live: coupons.filter((c) => stateKey(c) === "live").length, scheduled: coupons.filter((c) => stateKey(c) === "scheduled").length, inactive: coupons.filter((c) => stateKey(c) === "inactive").length, uses: coupons.reduce((sum, c) => sum + c.usedCount, 0) };
  const refresh = () => client.invalidateQueries({ queryKey: ["coupons", scope] }); const onError = (e: unknown) => message.error(getAuthError(e));
  const save = useMutation({
    mutationFn: (v: FormValues) => {
      const data = {
        // Cleared optional fields are sent as null so an edit can remove them.
        code: v.code, description: v.description || null, type: v.type, isActive: v.isActive, isPublic: v.isPublic,
        value: v.type === "fixed" ? toPaise(v.value)! : v.value,
        minOrderAmount: toPaise(v.minOrderAmount) ?? 0, maxDiscountAmount: (v.type === "percentage" && toPaise(v.maxDiscountAmount)) || null,
        startsAt: v.period?.[0]?.toISOString() ?? null, endsAt: v.period?.[1]?.toISOString() ?? null, usageLimit: v.usageLimit || null, perUserLimit: v.perUserLimit || null,
      } as Partial<Coupon>;
      return editing && editing !== "new" ? api.update(editing.id, data) : api.create(data);
    },
    onSuccess: () => { message.success("Coupon saved"); setEditing(null); refresh(); }, onError,
  });
  const toggle = useMutation({ mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api.update(id, { isActive }), onSuccess: refresh, onError });
  const remove = useMutation({ mutationFn: api.remove, onSuccess: () => { message.success("Coupon deleted"); refresh(); }, onError });
  const open = (c: Coupon | "new") => {
    setEditing(c);
    form.setFieldsValue(c === "new" ? { code: "", description: "", type: "percentage", value: undefined, minOrderAmount: undefined, maxDiscountAmount: undefined, period: undefined, usageLimit: undefined, perUserLimit: 1, isActive: true, isPublic: false } : {
      code: c.code, description: c.description ?? "", type: c.type, value: c.type === "fixed" ? toRupees(c.value) : c.value, minOrderAmount: toRupees(c.minOrderAmount) || undefined, maxDiscountAmount: toRupees(c.maxDiscountAmount),
      period: c.startsAt || c.endsAt ? ([c.startsAt ? dayjs(c.startsAt) : null, c.endsAt ? dayjs(c.endsAt) : null] as [Dayjs | null, Dayjs | null]) : undefined, usageLimit: c.usageLimit ?? undefined, perUserLimit: c.perUserLimit ?? undefined, isActive: c.isActive, isPublic: Boolean(c.isPublic),
    });
  };
  const columns = [
    { title: "Code", render: (_: unknown, c: Coupon) => <span><strong className="mono">{c.code}</strong><Button size="small" type="text" icon={<FiCopy />} aria-label={`Copy ${c.code}`} onClick={() => void navigator.clipboard?.writeText(c.code).then(() => message.success(`Copied ${c.code}`))} />{c.isPublic ? <Tag color="orange" style={{ marginLeft: 6 }}>Shown to shoppers</Tag> : <Tag style={{ marginLeft: 6 }}>Private</Tag>}<br /><small>{c.description}</small></span> },
    { title: "Discount", render: (_: unknown, c: Coupon) => describe(c) },
    { title: "Min. order", dataIndex: "minOrderAmount", render: (v: number) => (v ? money(v) : "—") },
    { title: "Valid", render: (_: unknown, c: Coupon) => (c.startsAt && c.endsAt ? `${dateLabel(c.startsAt)} → ${dateLabel(c.endsAt)}` : c.endsAt ? `Until ${dateLabel(c.endsAt)}` : c.startsAt ? `From ${dateLabel(c.startsAt)}` : "Always") },
    { title: "Used", render: (_: unknown, c: Coupon) => `${c.usedCount}${c.usageLimit ? ` / ${c.usageLimit}` : ""}` },
    { title: "State", render: (_: unknown, c: Coupon) => state(c) },
    ...(canManage ? [{ title: "", width: 150, render: (_: unknown, c: Coupon) => <Space>
      <Switch size="small" checked={c.isActive} onChange={(isActive) => toggle.mutate({ id: c.id, isActive })} title="Active" />
      <Button size="small" icon={<FiEdit2 />} onClick={() => open(c)} title="Edit" />
      <Popconfirm title="Delete this coupon?" description={c.usedCount ? "It has been used; pausing keeps the history clearer." : undefined} onConfirm={() => remove.mutate(c.id)}><Button size="small" danger icon={<FiTrash2 />} title="Delete" /></Popconfirm>
    </Space> }] : []),
  ];
  return <div className="modern-page content-page coupon-page">
    <PageHero kicker={copy.kicker} title={copy.title} description={copy.description}>
      {canManage && <Button type="primary" icon={<FiPlus />} onClick={() => open("new")}>New coupon</Button>}
    </PageHero>
    <section className="catalog-summary-grid"><article><span><FiPercent /></span><div><small>Total coupons</small><strong>{coupons.length}</strong><em>Across this promotion scope</em></div></article><article><span><FiActivity /></span><div><small>Live now</small><strong>{counts.live}</strong><em>Available to customers</em></div></article><article><span><FiClock /></span><div><small>Scheduled</small><strong>{counts.scheduled}</strong><em>Launching later</em></div></article><article className={counts.inactive ? "attention" : ""}><span><FiSlash /></span><div><small>Inactive</small><strong>{counts.inactive}</strong><em>{counts.uses} total redemptions</em></div></article></section>
    <article className="panel directory-panel catalog-directory"><div className="table-toolbar wrap"><Input prefix={<FiSearch />} placeholder="Search code or description…" value={search} onChange={(e) => setSearch(e.target.value)} allowClear /><Segmented value={filter} onChange={(value) => setFilter(value as CouponState | "all")} options={[{ value: "all", label: "All" }, { value: "live", label: "Live" }, { value: "scheduled", label: "Scheduled" }, { value: "inactive", label: "Inactive" }]} /></div><QueryView query={query} label="coupons"><Table rowKey="id" columns={columns} dataSource={filtered} loading={query.isFetching} scroll={{ x: 900 }} locale={{ emptyText: <Empty description="No coupons match these filters" /> }} pagination={{ pageSize: 10, hideOnSinglePage: true, showTotal: (total) => `${total} coupons` }} /></QueryView></article>
    <Modal width={620} open={Boolean(editing)} title={editing === "new" ? "New coupon" : "Edit coupon"} okText="Save coupon" confirmLoading={save.isPending} onCancel={() => setEditing(null)} onOk={() => form.submit()} forceRender>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
        <div className="form-grid">
          <Form.Item name="code" label="Code" normalize={(v: string) => v?.toUpperCase().replace(/\s/g, "")} rules={[{ required: true, pattern: /^[A-Z0-9_-]{3,40}$/, message: "3–40 letters, digits, - or _" }, { validator: async (_, v?: string) => { if (v && coupons.some((c) => c.code === v && (editing === "new" || c.id !== editing?.id))) throw new Error("You already have this code"); } }]}>
            <Input className="mono" placeholder="WELCOME10" addonAfter={<Button size="small" type="text" icon={<FiRefreshCw />} aria-label="Generate a code" onClick={() => form.setFieldValue("code", randomCode(scope === "store" ? "SHOP" : "SAVE"))} />} />
          </Form.Item>
          <Form.Item name="type" label="Discount type"><Radio.Group optionType="button" options={[{ value: "percentage", label: "Percent" }, { value: "fixed", label: "Fixed ₹" }]} /></Form.Item>
        </div>
        <Form.Item name="description" label="Description"><Input maxLength={255} /></Form.Item>
        <div className="form-grid">
          <Form.Item name="value" label={type === "fixed" ? "Amount off (₹)" : "Percent off"} dependencies={["minOrderAmount"]} extra={type === "percentage" ? "Over 50%? Add a max discount to limit your cost." : "Set a minimum order above this amount."}
            rules={[{ required: true, message: "Enter the discount" }, ({ getFieldValue }) => ({ validator: async (_, v?: number) => { const min = getFieldValue("minOrderAmount") as number | undefined; if (type === "fixed" && v && min && v >= min) throw new Error("Must be less than the minimum order"); } })]}><InputNumber min={1} max={type === "fixed" ? 10_000_000 : 100} precision={type === "fixed" ? 2 : 0} style={{ width: "100%" }} /></Form.Item>
          {type === "percentage" ? <Form.Item name="maxDiscountAmount" label="Max discount (₹)"><InputNumber min={1} precision={2} style={{ width: "100%" }} /></Form.Item> : <span />}
          <Form.Item name="minOrderAmount" label="Minimum order (₹)"><InputNumber min={0} precision={2} style={{ width: "100%" }} /></Form.Item>
          <Form.Item name="period" label="Valid between" rules={[{ validator: async (_, value) => { if (value?.[0] && value?.[1] && !value[1].isAfter(value[0])) throw new Error("End time must be after start time"); } }]}><DatePicker.RangePicker showTime allowEmpty={[true, true]} style={{ width: "100%" }} /></Form.Item>
          <Form.Item name="usageLimit" label="Total uses (blank = unlimited)" dependencies={["perUserLimit"]} rules={[({ getFieldValue }) => ({ validator: async (_, v?: number) => { const per = getFieldValue("perUserLimit") as number | undefined; if (v && per && v < per) throw new Error("Can't be less than uses per customer"); } })]}><InputNumber min={1} precision={0} style={{ width: "100%" }} /></Form.Item>
          <Form.Item name="perUserLimit" label="Uses per customer"><InputNumber min={1} precision={0} style={{ width: "100%" }} /></Form.Item>
        </div>
        <div className="form-grid">
          <Form.Item name="isActive" label="Active" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name="isPublic" label={scope === "store" ? "Show on your product pages and shop" : "Show on product pages"} valuePropName="checked" extra="Shoppers see this code under “Offers”. Leave off for private codes you share yourself."><Switch /></Form.Item>
        </div>
        <Summary store={scope === "store"} />
      </Form>
    </Modal>
  </div>;
}

export default function Coupons() {
  const canManage = useCan("coupons.manage");
  return <CouponManager api={adminApi.coupons} scope="platform" canManage={canManage} copy={{ kicker: "Promotions", title: "Platform coupons", description: "Marketplace-wide discount codes, funded by the platform. Sellers manage their own store coupons." }} />;
}

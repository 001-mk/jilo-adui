import { useDeferredValue, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Descriptions, Empty, Form, Input, InputNumber, Modal, Popconfirm, Radio, Segmented, Select, Space, Switch, Table, Tag, TreeSelect, message } from "../../ui";
import { FiEdit2, FiPlus, FiTrash2 } from "react-icons/fi";
import { adminApi, money, type Category } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { commissionApi, commissionMath, type CommissionRule, type CommissionRuleInput, type RepricePreview } from "../../api/commerce";
import { PageHero, QueryView } from "../../components/ui";
import VendorPicker from "../../components/VendorPicker";

const SCOPE_LABEL: Record<CommissionRule["scope"], string> = { global: "Everything (default)", category: "Category", vendor: "Seller", product: "Product" };
const SCOPE_COLOR: Record<CommissionRule["scope"], string> = { global: "default", category: "blue", vendor: "purple", product: "orange" };
const ORDER: CommissionRule["scope"][] = ["product", "vendor", "category", "global"];

type FormValues = { scope: CommissionRule["scope"]; scopeId?: string; mode: CommissionRule["mode"]; type: CommissionRule["type"]; rate: number; fixedRupees: number; isActive: boolean; note?: string };
const toInput = (v: FormValues, id?: string): CommissionRuleInput => ({ id, scope: v.scope, scopeId: v.scope === "global" ? null : v.scopeId, mode: v.mode, type: v.type, rate: v.type === "fixed" ? 0 : Number(v.rate || 0), fixedAmount: v.type === "percentage" ? 0 : Math.round(Number(v.fixedRupees || 0) * 100), isActive: v.isActive, note: v.note });

/**
 * Commission & markup rules. The most specific active rule wins: product → seller → category → default.
 * Saving re-prices affected listings (markup), so every save shows its impact first.
 */
export default function Commission() {
  const client = useQueryClient(); const [form] = Form.useForm<FormValues>();
  const [editing, setEditing] = useState<CommissionRule | "new" | null>(null);
  const [impact, setImpact] = useState<RepricePreview | null>(null);
  const [scopeFilter, setScopeFilter] = useState<CommissionRule["scope"] | "all">("all");
  const rules = useQuery({ queryKey: ["commission-rules"], queryFn: commissionApi.rules });
  const categories = useQuery({ queryKey: ["admin-categories"], queryFn: adminApi.categories.list, staleTime: 5 * 60_000 });
  const refresh = () => ["commission-rules", "products", "product"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const onError = (e: unknown) => message.error(getAuthError(e));
  const preview = useMutation({ mutationFn: commissionApi.preview, onSuccess: setImpact, onError });
  const save = useMutation({ mutationFn: commissionApi.save, onSuccess: (r) => { message.success(r.repriced ? `Rule saved. ${r.repriced} listing price${r.repriced === 1 ? "" : "s"} updated.` : "Rule saved"); setEditing(null); setImpact(null); refresh(); }, onError });
  const remove = useMutation({ mutationFn: commissionApi.remove, onSuccess: (r) => { message.success(r.repriced ? `Rule deleted. ${r.repriced} prices updated.` : "Rule deleted"); refresh(); }, onError });

  const open = (r: CommissionRule | "new") => {
    setEditing(r); setImpact(null);
    form.setFieldsValue(r === "new"
      ? { scope: "category", scopeId: undefined, mode: "commission", type: "percentage", rate: 10, fixedRupees: 0, isActive: true, note: "" }
      : { scope: r.scope, scopeId: r.scopeId ?? undefined, mode: r.mode, type: r.type, rate: r.rate, fixedRupees: r.fixedAmount / 100, isActive: r.isActive, note: r.note });
  };
  const current = editing && editing !== "new" ? editing : null;
  const submit = async () => {
    const v = await form.validateFields().catch(() => null);
    if (!v) return;
    const input = toInput(v, current?.id);
    // Always show what the change does to prices before it happens.
    const p = await commissionApi.preview(input).catch((e) => { onError(e); return null; });
    if (!p) return;
    if (!p.variants) { save.mutate(input); return; }
    Modal.confirm({
      title: `This re-prices ${p.variants} listing${p.variants === 1 ? "" : "s"} (${p.products} product${p.products === 1 ? "" : "s"})`,
      content: <ImpactList impact={p} />, width: 560, okText: "Save and update prices",
      onOk: () => save.mutateAsync(input),
    });
  };

  const list = (rules.data ?? []).filter((r) => scopeFilter === "all" || r.scope === scopeFilter).sort((a, b) => ORDER.indexOf(a.scope) - ORDER.indexOf(b.scope));
  return <div className="modern-page">
    <PageHero kicker="Marketplace" title="Commission & markup" description="How the marketplace earns on every sale. The most specific rule wins: product, then seller, then category, then the default.">
      <Button type="primary" icon={<FiPlus />} onClick={() => open("new")}>New rule</Button>
    </PageHero>
    <Alert className="page-alert" type="info" showIcon message="Commission vs markup"
      description={<span><strong>Commission</strong>: the seller sets the selling price and the marketplace keeps a share (₹600 at 20% → seller gets ₹480). <strong>Markup</strong>: the seller sets what they want to receive and the marketplace adds its margin on top (₹500 + 20% → customers pay ₹600). Placed orders always keep the rule they were sold under.</span>} />
    <Calculator />
    <article className="panel directory-panel">
      <div className="table-toolbar wrap"><Segmented value={scopeFilter} onChange={(v) => setScopeFilter(v as typeof scopeFilter)} options={[{ value: "all", label: "All rules" }, ...ORDER.map((s) => ({ value: s, label: SCOPE_LABEL[s].replace(" (default)", "") }))]} /></div>
      <QueryView query={rules} label="commission rules">
        <Table<CommissionRule> rowKey="id" dataSource={list} pagination={false} scroll={{ x: 760 }} locale={{ emptyText: <Empty description="No rules here" /> }} columns={[
          { title: "Applies to", render: (_, r) => <Space><Tag color={SCOPE_COLOR[r.scope]}>{SCOPE_LABEL[r.scope]}</Tag>{r.scopeName && <strong>{r.scopeName}</strong>}</Space> },
          { title: "Model", width: 120, render: (_, r) => <Tag color={r.mode === "markup" ? "green" : "geekblue"}>{r.mode === "markup" ? "Markup" : "Commission"}</Tag> },
          { title: "Rate", render: (_, r) => commissionMath.describe(r) },
          { title: "Example on ₹1,000", render: (_, r) => r.mode === "markup" ? `customer ${money(commissionMath.customerPrice(r, 100_000))}, seller ₹1,000` : `customer ₹1,000, seller ${money(commissionMath.sellerReceives(r, 100_000))}` },
          { title: "Active", width: 80, render: (_, r) => r.isActive ? <Tag color="green">On</Tag> : <Tag>Off</Tag> },
          { title: "", width: 100, render: (_, r) => <Space>
            <Button size="small" icon={<FiEdit2 />} onClick={() => open(r)} aria-label="Edit rule" />
            {r.scope !== "global" && <Popconfirm title="Delete this rule?" description="Affected listings fall back to the next rule and are re-priced." onConfirm={() => remove.mutate(r.id)}><Button size="small" danger icon={<FiTrash2 />} aria-label="Delete rule" /></Popconfirm>}
          </Space> },
        ]} />
      </QueryView>
    </article>

    <Modal width={680} open={Boolean(editing)} title={current ? "Edit rule" : "New rule"} okText="Review & save" confirmLoading={save.isPending} onOk={submit} onCancel={() => setEditing(null)} forceRender>
      <Form form={form} layout="vertical" requiredMark={false} onValuesChange={() => setImpact(null)}>
        <Form.Item name="scope" label="Applies to"><Radio.Group optionType="button" disabled={Boolean(current)} options={ORDER.slice().reverse().map((s) => ({ value: s, label: SCOPE_LABEL[s].replace(" (default)", "") }))} /></Form.Item>
        <Form.Item noStyle shouldUpdate={(a, b) => a.scope !== b.scope}>
          {({ getFieldValue }) => {
            const scope = getFieldValue("scope") as CommissionRule["scope"];
            if (scope === "global") return <Alert type="info" showIcon message="The default for everything without a more specific rule." style={{ marginBottom: 16 }} />;
            return <Form.Item name="scopeId" label={SCOPE_LABEL[scope]} rules={[{ required: true, message: "Choose one" }]}>
              {scope === "category" ? <TreeSelect showSearch treeNodeFilterProp="title" disabled={Boolean(current)} treeData={categoryTree(categories.data ?? [])} placeholder="Choose a category (sub-categories inherit it)" />
                : scope === "vendor" ? <VendorPicker disabled={Boolean(current)} />
                : <ProductPicker disabled={Boolean(current)} />}
            </Form.Item>;
          }}
        </Form.Item>
        <div className="form-grid">
          <Form.Item name="mode" label="Model"><Radio.Group options={[{ value: "commission", label: "Commission (from seller price)" }, { value: "markup", label: "Markup (added on top)" }]} /></Form.Item>
          <Form.Item name="type" label="Type"><Segmented options={[{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed ₹" }, { value: "hybrid", label: "Both" }]} /></Form.Item>
        </div>
        <Form.Item noStyle shouldUpdate={(a, b) => a.type !== b.type}>
          {({ getFieldValue }) => <div className="form-grid">
            {getFieldValue("type") !== "fixed" && <Form.Item name="rate" label="Percentage" rules={[{ required: true }, { type: "number", min: 0, max: 100 }]}><InputNumber min={0} max={100} step={0.5} precision={2} addonAfter="%" style={{ width: "100%" }} /></Form.Item>}
            {getFieldValue("type") !== "percentage" && <Form.Item name="fixedRupees" label="Fixed amount per unit" rules={[{ required: true }]}><InputNumber min={0} precision={2} addonBefore="₹" style={{ width: "100%" }} /></Form.Item>}
          </div>}
        </Form.Item>
        <div className="form-grid">
          <Form.Item name="note" label="Note (internal)"><Input maxLength={200} placeholder="e.g. Agreed in seller contract, Jan 2027" /></Form.Item>
          <Form.Item name="isActive" label="Active" valuePropName="checked"><Switch /></Form.Item>
        </div>
        <Form.Item noStyle shouldUpdate>{({ getFieldsValue }) => <RuleExample values={getFieldsValue() as FormValues} />}</Form.Item>
        <Space><Button loading={preview.isPending} onClick={async () => { const v = await form.validateFields().catch(() => null); if (v) preview.mutate(toInput(v, current?.id)); }}>Check price impact</Button>{impact && <span className="modal-copy">{impact.variants ? `${impact.variants} listing prices would change` : "No listing prices change"}</span>}</Space>
        {impact && impact.variants > 0 && <ImpactList impact={impact} />}
      </Form>
    </Modal>
  </div>;
}

function ImpactList({ impact }: { impact: RepricePreview }) {
  return <div style={{ marginTop: 12 }}>
    {impact.cappedAtMrp > 0 && <Alert type="warning" showIcon style={{ marginBottom: 8 }} message={`${impact.cappedAtMrp} listing${impact.cappedAtMrp === 1 ? "" : "s"} would go above MRP, so their price stops at the MRP (smaller margin).`} />}
    <Table size="small" rowKey={(r) => `${r.name}-${r.variant}`} pagination={false} dataSource={impact.sample} columns={[
      { title: "Listing", render: (_: unknown, r) => `${r.name} · ${r.variant}` },
      { title: "Now", align: "right" as const, render: (_: unknown, r) => money(r.from) },
      { title: "After", align: "right" as const, render: (_: unknown, r) => <strong>{money(r.to)}</strong> },
    ]} />
    {impact.variants > impact.sample.length && <small className="modal-copy">…and {impact.variants - impact.sample.length} more</small>}
  </div>;
}

/** Worked example for the rule being edited. */
function RuleExample({ values }: { values: FormValues }) {
  if (!values?.mode) return null;
  const r = { mode: values.mode, type: values.type, rate: Number(values.rate || 0), fixedAmount: Math.round(Number(values.fixedRupees || 0) * 100) };
  const base = 50_000;
  const customer = commissionMath.customerPrice(r, base); const seller = commissionMath.sellerReceives(r, base);
  return <Descriptions size="small" column={3} bordered style={{ marginBottom: 12 }} items={[
    { label: values.mode === "markup" ? "Seller asks" : "Seller lists at", children: money(base) },
    { label: "Customer pays", children: money(customer) },
    { label: "Seller receives", children: <span>{money(seller)} <small className="modal-copy">(marketplace {money(customer - seller)})</small></span> },
  ]} />;
}

/** The interactive calculator from the commission plan, including the gateway fee. */
function Calculator() {
  const [amount, setAmount] = useState<number>(1000); const [mode, setMode] = useState<"commission" | "markup">("markup");
  const [type, setType] = useState<"percentage" | "fixed" | "hybrid">("percentage"); const [rate, setRate] = useState<number>(15); const [fixed, setFixed] = useState<number>(0); const [gateway, setGateway] = useState<number>(2);
  const r = { mode, type, rate, fixedAmount: Math.round(fixed * 100) };
  const base = Math.round((amount || 0) * 100);
  const customer = commissionMath.customerPrice(r, base); const seller = commissionMath.sellerReceives(r, base);
  const gross = customer - seller;
  const fee = Math.round(customer * (gateway / 100) * 1.18); // gateway fee + 18% GST on the fee
  return <article className="panel">
    <div className="panel-heading"><div><span>Calculator</span><h3>What each side gets</h3></div></div>
    <Space wrap size="middle">
      <InputNumber addonBefore={mode === "markup" ? "Seller wants ₹" : "Selling price ₹"} min={0} value={amount} onChange={(v) => setAmount(Number(v) || 0)} />
      <Segmented value={mode} onChange={(v) => setMode(v as typeof mode)} options={[{ value: "markup", label: "Markup" }, { value: "commission", label: "Commission" }]} />
      <Segmented value={type} onChange={(v) => setType(v as typeof type)} options={[{ value: "percentage", label: "%" }, { value: "fixed", label: "₹" }, { value: "hybrid", label: "% + ₹" }]} />
      {type !== "fixed" && <InputNumber addonAfter="%" min={0} max={100} value={rate} onChange={(v) => setRate(Number(v) || 0)} style={{ width: 110 }} />}
      {type !== "percentage" && <InputNumber addonBefore="₹" min={0} value={fixed} onChange={(v) => setFixed(Number(v) || 0)} style={{ width: 120 }} />}
      <InputNumber addonBefore="Gateway" addonAfter="%" min={0} max={10} step={0.1} value={gateway} onChange={(v) => setGateway(Number(v) || 0)} style={{ width: 170 }} />
    </Space>
    <section className="stat-grid" style={{ marginTop: 14 }}>
      <article className="stat-card"><div><span>Customer pays</span><h3>{money(customer)}</h3></div></article>
      <article className="stat-card"><div><span>Seller receives</span><h3>{money(seller)}</h3></div></article>
      <article className="stat-card"><div><span>Marketplace gross</span><h3>{money(gross)}</h3></div></article>
      <article className="stat-card"><div><span>Net after gateway fee</span><h3>{money(gross - fee)}</h3></div></article>
    </section>
    <small className="modal-copy">Gateway fee {money(fee)} incl. 18% GST on the fee. Net is before shipping, discounts, other taxes and running costs.</small>
  </article>;
}

type Node = { value: string; title: string; children: Node[] };
const categoryTree = (all: Category[]): Node[] => {
  const kids = (parent: string | null): Node[] => all.filter((c) => c.parentId === parent).map((c) => ({ value: c.id, title: c.name, children: kids(c.id) }));
  return kids(null);
};

function ProductPicker({ value, onChange, disabled }: { value?: string; onChange?: (v: string) => void; disabled?: boolean }) {
  const [term, setTerm] = useState(""); const search = useDeferredValue(term);
  const list = useQuery({ queryKey: ["commission-product-picker", search], queryFn: () => adminApi.products.list({ limit: 20, ...(search ? { search } : {}) }) });
  const options = useMemo(() => (list.data?.items ?? []).map((p) => ({ value: p.id, label: `${p.name} · ${p.vendor?.storeName ?? ""}` })), [list.data]);
  return <Select showSearch filterOption={false} value={value} onChange={onChange} disabled={disabled} onSearch={setTerm} loading={list.isFetching} options={options} placeholder="Search products" />;
}

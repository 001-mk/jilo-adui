import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AutoComplete, Button, Checkbox, Form, Input, InputNumber, Modal, Popover, Select, Space, Switch, Table, Tag, Tooltip, message } from "../../ui";
import { FiCheck, FiImage, FiPlus, FiTrash2, FiX } from "react-icons/fi";
import { commissionMath, type CommissionRuleView } from "../../api/commerce";
import type { CategoryAttribute } from "../../api/operations";

import { emptyVariant, type FormVariant, type VariantOption } from "./variants";

const MAX_COMBINATIONS = 200;
const COMMON_OPTIONS = ["Colour", "Size", "Weight", "Material", "Capacity", "Flavour", "Pack quantity", "Storage", "Finish", "Pattern"];
const SEP = "\u0001";

/** GS1 check digit (same rule the API applies). */
const validGtin = (code: string) => {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const d = code.split("").map(Number); const check = d.pop()!;
  const sum = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
};

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** A variant's value for an option; attribute keys may differ in case ("colour" vs "Colour"). */
const valueOf = (v: Partial<FormVariant>, name: string) => Object.entries(v.attributes ?? {}).find(([k]) => same(k, name))?.[1];
const attrFor = (attrs: CategoryAttribute[], name: string) => attrs.find((a) => same(a.label, name) || same(a.key, name));
const comboKey = (c: Record<string, string>, names: string[]) => names.map((n) => c[n]).join(SEP);
const skuPart = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "");

/** Options a saved product already uses, read back from its variants' attributes (first-seen order). */
function optionsFromVariants(variants: Partial<FormVariant>[], attrs: CategoryAttribute[]): VariantOption[] {
  const out: VariantOption[] = [];
  for (const v of variants) for (const [k, val] of Object.entries(v.attributes ?? {})) {
    // Category attributes that are not offered as choices (e.g. a per-variant "Shelf life") stay out.
    const a = attrFor(attrs, k); if (a && a.type !== "select" && !variants.every((x) => valueOf(x, k))) continue;
    let o = out.find((x) => same(x.name, k)); if (!o) out.push((o = { name: k, values: [] }));
    if (val && !o.values.includes(val)) o.values.push(val);
  }
  return variants.length > 1 ? out.filter((o) => o.values.length > 0) : out.filter((o) => o.values.length > 1);
}

function combinations(options: VariantOption[]): Record<string, string>[] {
  let combos: Record<string, string>[] = [{}];
  for (const o of options) combos = combos.flatMap((c) => o.values.map((v) => ({ ...c, [o.name]: v })));
  return options.length ? combos : [];
}

/**
 * Variant configuration in three steps, like the big marketplaces:
 * 1. options (pre-filled from the category template), 2. the combination matrix (untick what you don't sell),
 * 3. one row per sellable combination with its own SKU, price, stock and image, with bulk editing.
 */
export function VariantSection({ seed, seedKey, variantAttrs, rule }: { seed: Partial<FormVariant>[]; seedKey: string; variantAttrs: CategoryAttribute[]; rule?: CommissionRuleView }) {
  const form = Form.useFormInstance();
  const [options, setOptions] = useState<VariantOption[]>([]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [defaults, setDefaults] = useState<{ prefix: string; price?: number; mrp?: number | null; stock?: number }>({ prefix: "" });

  // Load the options and matrix from the saved variants each time another product is opened.
  useEffect(() => {
    const opts = optionsFromVariants(seed, variantAttrs);
    setOptions(opts);
    const names = opts.map((o) => o.name);
    const have = new Set(seed.map((v) => comboKey(Object.fromEntries(names.map((n) => [n, valueOf(v, n) ?? ""])), names)));
    setExcluded(new Set(combinations(opts).map((c) => comboKey(c, names)).filter((k) => !have.has(k))));
    setDefaults({ prefix: "" });
  }, [seedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = options.filter((o) => o.name.trim() && o.values.length);
  const names = ready.map((o) => o.name);
  const combos = useMemo(() => combinations(ready), [JSON.stringify(ready)]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = combos.filter((c) => !excluded.has(comboKey(c, names)));
  const variants = (Form.useWatch("variants", form) as FormVariant[] | undefined) ?? [];
  const gallery = (Form.useWatch("images", form) as string[] | undefined) ?? [];

  // What "Update variants" would do, shown before the seller clicks it.
  const plan = useMemo(() => {
    const kept = new Set<number>();
    const rows = chosen.map((c) => { const i = variants.findIndex((v, j) => !kept.has(j) && names.every((n) => valueOf(v, n) === c[n])); if (i >= 0) kept.add(i); return { combo: c, index: i }; });
    const removed = variants.filter((_, i) => !kept.has(i));
    return { rows, added: rows.filter((r) => r.index < 0).length, removed };
  }, [JSON.stringify(chosen), variants]); // eslint-disable-line react-hooks/exhaustive-deps
  const inSync = plan.added === 0 && plan.removed.length === 0 && plan.rows.every((r, i) => r.index === i);

  const suggestions = variantAttrs.filter((a) => !options.some((o) => same(o.name, a.label)));
  const addOption = (name = "") => {
    if (options.length >= 3) { message.warning("Up to 3 options (e.g. Colour, Size, Material)"); return; }
    setOptions((all) => [...all, { name, values: [] }]);
  };
  const setOption = (i: number, patch: Partial<VariantOption>) => setOptions((all) => all.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const toggle = (keys: string[], on: boolean) => setExcluded((cur) => { const next = new Set(cur); keys.forEach((k) => (on ? next.delete(k) : next.add(k))); return next; });

  const apply = () => {
    if (chosen.length > MAX_COMBINATIONS) { message.warning(`Up to ${MAX_COMBINATIONS} variants per product`); return; }
    const template = variants[0];
    const base = { price: defaults.price ?? template?.price, compareAtPrice: defaults.mrp !== undefined ? defaults.mrp : template?.compareAtPrice ?? null, stock: defaults.stock ?? template?.stock ?? 0, weightGrams: template?.weightGrams ?? null };
    const prefix = skuPart(defaults.prefix || (form.getFieldValue("name") as string) || "SKU").slice(0, 24) || "SKU";
    const used = new Set(plan.rows.filter((r) => r.index >= 0).map((r) => variants[r.index]!.sku?.toUpperCase()));
    const next = plan.rows.map(({ combo, index }) => {
      const title = names.map((n) => combo[n]).join(" / ").slice(0, 120);
      if (index >= 0) {
        const v = variants[index]!; const others = Object.fromEntries(Object.entries(v.attributes ?? {}).filter(([k]) => !names.some((n) => same(n, k))));
        // Keep a name the seller wrote ("Small pouch"); rename ones made from the option values.
        const auto = names.map((n) => valueOf(v, n)).filter(Boolean).join(" / ");
        return { ...v, title: !v.title?.trim() || v.title === auto ? title : v.title, attributes: { ...others, ...combo } };
      }
      let sku = `${prefix}-${names.map((n) => skuPart(combo[n]!)).join("-")}`.slice(0, 64); let n = 2;
      while (used.has(sku)) sku = `${sku.slice(0, 60)}-${n++}`;
      used.add(sku);
      return { ...emptyVariant, ...base, sku, title, attributes: combo } as FormVariant;
    });
    const commit = () => { form.setFieldsValue({ variants: next.length ? next : [{ ...emptyVariant, ...base } as FormVariant] }); message.success(`${next.length} variant${next.length === 1 ? "" : "s"}. Check prices and stock below.`); };
    const withStock = plan.removed.filter((v) => v.id || (v.stock ?? 0) > 0);
    if (withStock.length) Modal.confirm({ title: `Remove ${plan.removed.length} variant${plan.removed.length === 1 ? "" : "s"}?`, content: `${withStock.slice(0, 6).map((v) => v.title || v.sku).join(", ")}${withStock.length > 6 ? "…" : ""} will be removed when you save. Their stock goes with them.`, okText: "Remove", okType: "danger", onOk: commit });
    else commit();
  };

  return <>
    <div className="variant-card">
      <Space style={{ width: "100%", justifyContent: "space-between" }} wrap>
        <h4 style={{ margin: 0 }}>Options shoppers choose</h4>
        <Space wrap size={4}>
          {suggestions.map((a) => <Button key={a.id} size="small" icon={<FiPlus />} onClick={() => addOption(a.label)}>{a.label}</Button>)}
          <Button size="small" type="dashed" icon={<FiPlus />} onClick={() => addOption()}>Other option</Button>
        </Space>
      </Space>
      <p className="modal-copy" style={{ margin: "6px 0 12px" }}>
        {options.length ? "Add every value you sell. Each combination becomes a variant with its own SKU, price, stock and image." : "One price and stock for everything? Skip this. Sold in several sizes, colours or weights? Add the options here."}
        {suggestions.length > 0 && !options.length && " Suggested for this category above."}
      </p>
      {options.map((o, i) => {
        const attr = attrFor(variantAttrs, o.name); const fixed = attr?.type === "select" && attr.options.length > 0;
        return <div key={i} className="option-row">
          <AutoComplete value={o.name} placeholder="Option, e.g. Colour" style={{ width: 170 }} options={[...variantAttrs.map((a) => a.label), ...COMMON_OPTIONS].filter((n, j, all) => all.indexOf(n) === j && !options.some((x, k) => k !== i && same(x.name, n))).map((value) => ({ value }))}
            onChange={(e) => setOption(i, { name: e.target.value })}
            onBlur={() => { const a = attrFor(variantAttrs, o.name); if (a) setOption(i, { name: a.label }); }} />
          <Select mode={fixed ? "multiple" : "tags"} style={{ flex: 1, minWidth: 0 }} value={o.values} tokenSeparators={[","]} placeholder={fixed ? `Pick ${attr!.label.toLowerCase()} values` : "Type a value and press Enter, e.g. Red, Blue"}
            options={(fixed ? attr!.options : o.values).map((v) => ({ value: v, label: v }))} onChange={(v: string[]) => setOption(i, { values: [...new Set(v.map((x) => x.trim()).filter(Boolean))].slice(0, 30) })} />
          {fixed && <Button size="small" type="link" onClick={() => setOption(i, { values: o.values.length === attr!.options.length ? [] : [...attr!.options] })}>{o.values.length === attr!.options.length ? "None" : "All"}</Button>}
          <Button size="small" type="text" danger aria-label={`Remove ${o.name || "option"}`} icon={<FiTrash2 />} onClick={() => setOptions((all) => all.filter((_, j) => j !== i))} />
        </div>;
      })}
      {combos.length > 0 && <>
        <Space style={{ width: "100%", justifyContent: "space-between", margin: "12px 0 6px" }} wrap>
          <strong>Combinations you sell <small className="modal-copy">({chosen.length} of {combos.length})</small></strong>
          <Space size={4}><Button size="small" onClick={() => setExcluded(new Set())}>All</Button><Button size="small" onClick={() => setExcluded(new Set(combos.map((c) => comboKey(c, names))))}>None</Button></Space>
        </Space>
        {ready.length === 2 ? <Matrix rows={ready[0]!} cols={ready[1]!} isOn={(r, c) => !excluded.has(comboKey({ [names[0]!]: r, [names[1]!]: c }, names))} onToggle={(pairs, on) => toggle(pairs.map(([r, c]) => comboKey({ [names[0]!]: r, [names[1]!]: c }, names)), on)} />
          : <div className="combo-chips">{combos.map((c) => { const k = comboKey(c, names); const on = !excluded.has(k); return <button type="button" key={k} className={on ? "combo-chip on" : "combo-chip"} aria-pressed={on} onClick={() => toggle([k], !on)}>{on ? <FiCheck /> : <FiX />} {names.map((n) => c[n]).join(" / ")}</button>; })}</div>}
        {chosen.length > MAX_COMBINATIONS && <p className="field-error">That is {chosen.length} variants; the limit is {MAX_COMBINATIONS}. Untick some or remove values.</p>}
        <div className="option-defaults">
          <span>New variants start with</span>
          <InputNumber size="small" addonBefore={rule?.mode === "markup" ? "You get ₹" : "Price ₹"} min={0} precision={2} value={defaults.price} placeholder={variants[0]?.price ? String(variants[0].price) : undefined} onChange={(v) => setDefaults((d) => ({ ...d, price: v ?? undefined }))} style={{ width: 150 }} />
          <InputNumber size="small" addonBefore="MRP ₹" min={0} precision={2} value={defaults.mrp ?? undefined} onChange={(v) => setDefaults((d) => ({ ...d, mrp: v ?? null }))} style={{ width: 140 }} />
          <InputNumber size="small" addonBefore="Stock" min={0} precision={0} value={defaults.stock} onChange={(v) => setDefaults((d) => ({ ...d, stock: v ?? undefined }))} style={{ width: 120 }} />
          <Input size="small" addonBefore="SKU prefix" value={defaults.prefix} maxLength={24} placeholder="From the name" onChange={(e) => setDefaults((d) => ({ ...d, prefix: e.target.value }))} style={{ width: 210 }} />
        </div>
        <Space style={{ marginBottom: 12 }} wrap>
          <Button type="primary" disabled={inSync || chosen.length > MAX_COMBINATIONS} onClick={apply}>{inSync ? "Variants are up to date" : "Update variants"}</Button>
          {!inSync && <small className="modal-copy">{[plan.added && `${plan.added} new`, plan.removed.length && `${plan.removed.length} removed`, plan.rows.length - plan.added && `${plan.rows.length - plan.added} kept with their prices and stock`].filter(Boolean).join(" · ")}</small>}
        </Space>
      </>}
    </div>
    <VariantTable names={names} variantAttrs={variantAttrs.filter((a) => !names.some((n) => same(n, a.label)))} gallery={gallery} rule={rule} />
  </>;
}

/** Two options as a grid (rows × columns); a header ticks or unticks its whole row or column. */
function Matrix({ rows, cols, isOn, onToggle }: { rows: VariantOption; cols: VariantOption; isOn: (r: string, c: string) => boolean; onToggle: (pairs: [string, string][], on: boolean) => void }) {
  const line = (pairs: [string, string][]) => { const all = pairs.every(([r, c]) => isOn(r, c)); return { all, some: !all && pairs.some(([r, c]) => isOn(r, c)), flip: () => onToggle(pairs, !all) }; };
  return <div className="combo-matrix"><table>
    <thead><tr><th>{rows.name} \ {cols.name}</th>{cols.values.map((c) => { const l = line(rows.values.map((r) => [r, c])); return <th key={c}><Checkbox checked={l.all} indeterminate={l.some} onChange={l.flip}>{c}</Checkbox></th>; })}</tr></thead>
    <tbody>{rows.values.map((r) => { const l = line(cols.values.map((c) => [r, c])); return <tr key={r}><th><Checkbox checked={l.all} indeterminate={l.some} onChange={l.flip}>{r}</Checkbox></th>
      {cols.values.map((c) => <td key={c}><Checkbox aria-label={`${r} / ${c}`} checked={isOn(r, c)} onChange={() => onToggle([[r, c]], !isOn(r, c))} /></td>)}</tr>; })}</tbody>
  </table></div>;
}

/** One row per sellable combination, with bulk editing for the selected rows. */
function VariantTable({ names, variantAttrs, gallery, rule }: { names: string[]; variantAttrs: CategoryAttribute[]; gallery: string[]; rule?: CommissionRuleView }) {
  const form = Form.useFormInstance();
  const [selected, setSelected] = useState<number[]>([]);
  const [bulk, setBulk] = useState<{ price?: number; mrp?: number; stock?: number; weight?: number }>({});
  const variants = (Form.useWatch("variants", form) as FormVariant[] | undefined) ?? [];
  const values = names.map((n) => ({ name: n, values: [...new Set(variants.map((v) => valueOf(v, n)).filter((x): x is string => Boolean(x)))] }));
  const missingRequired = (v: FormVariant) => variantAttrs.filter((a) => a.required && !valueOf(v, a.label)?.trim()).map((a) => a.label);

  return <Form.List name="variants" rules={[{ validator: async (_, v) => { if (!v?.length) throw new Error("Add at least one variant"); } }]}>
    {(fields, { add, remove }, { errors }) => {
      const sel = fields.filter((f) => selected.includes(f.key));
      const setEach = (field: keyof FormVariant, value: unknown) => sel.forEach((f) => form.setFieldValue(["variants", f.name, field], value));
      const applyBulk = () => {
        if (bulk.price !== undefined) setEach("price", bulk.price);
        if (bulk.mrp !== undefined) setEach("compareAtPrice", bulk.mrp);
        if (bulk.stock !== undefined) setEach("stock", bulk.stock);
        if (bulk.weight !== undefined) setEach("weightGrams", bulk.weight);
        message.success(`Updated ${sel.length} variant${sel.length === 1 ? "" : "s"}`); setBulk({});
      };
      const pickWith = (name: string, value: string) => setSelected(fields.filter((f) => valueOf(variants[f.name] ?? {}, name) === value).map((f) => f.key));
      return <>
        <Space style={{ width: "100%", justifyContent: "space-between", margin: "4px 0 8px" }} wrap>
          <h4 style={{ margin: 0 }}>Variants <small className="modal-copy">({fields.length})</small></h4>
          {fields.length > 1 && values.some((o) => o.values.length > 1) && <Space size={4} wrap><small className="modal-copy">Select:</small>
            {values.flatMap((o) => o.values.map((v) => <Tag key={o.name + v} className="clickable-tag" onClick={() => pickWith(o.name, v)}>{v}</Tag>))}
          </Space>}
        </Space>
        {sel.length > 0 && <div className="bulk-bar">
          <strong>{sel.length} selected</strong>
          <InputNumber size="small" addonBefore={rule?.mode === "markup" ? "You get ₹" : "Price ₹"} min={0} precision={2} value={bulk.price} onChange={(v) => setBulk((b) => ({ ...b, price: v ?? undefined }))} style={{ width: 150 }} />
          <InputNumber size="small" addonBefore="MRP ₹" min={0} precision={2} value={bulk.mrp} onChange={(v) => setBulk((b) => ({ ...b, mrp: v ?? undefined }))} style={{ width: 140 }} />
          <InputNumber size="small" addonBefore="Stock" min={0} max={1000000} precision={0} value={bulk.stock} onChange={(v) => setBulk((b) => ({ ...b, stock: v ?? undefined }))} style={{ width: 120 }} />
          <InputNumber size="small" addonBefore="Weight g" min={1} max={100000} precision={0} value={bulk.weight} onChange={(v) => setBulk((b) => ({ ...b, weight: v ?? undefined }))} style={{ width: 140 }} />
          <Button size="small" type="primary" disabled={Object.values(bulk).every((v) => v === undefined)} onClick={applyBulk}>Apply</Button>
          <span className="bulk-sep" />
          <ImagePicker gallery={gallery} onPick={(url) => setEach("imageUrl", url)}><Button size="small" icon={<FiImage />}>Image</Button></ImagePicker>
          <Button size="small" onClick={() => setEach("isActive", true)}>Available</Button>
          <Button size="small" onClick={() => setEach("isActive", false)}>Unavailable</Button>
          <Button size="small" danger disabled={sel.length >= fields.length} onClick={() => { remove(sel.map((f) => f.name)); setSelected([]); }}>Remove</Button>
          <Button size="small" type="text" onClick={() => setSelected([])}>Clear</Button>
        </div>}
        <Table size="small" rowKey="key" dataSource={fields} pagination={false} scroll={{ x: 900 }} className="variant-table"
          rowSelection={fields.length > 1 ? { selectedRowKeys: selected, onChange: (keys) => setSelected(keys as number[]) } : undefined}
          expandable={{ expandedRowRender: (f) => <div className="form-grid variant-more">
            <Form.Item name={[f.name, "weightGrams"]} label="Packed weight (g)" extra="For courier rates."><InputNumber min={1} max={100000} precision={0} style={{ width: "100%" }} /></Form.Item>
            <Form.Item name={[f.name, "barcode"]} label="Barcode (EAN / UPC)" extra="Optional. Printed under the bar lines on the pack." rules={[{ validator: async (_, v?: string) => { if (v && !validGtin(v.trim())) throw new Error("Not a valid EAN-8, UPC-A, EAN-13 or GTIN-14 (check digit)"); } }]}><Input inputMode="numeric" maxLength={14} placeholder="e.g. 8901234567890" /></Form.Item>
            {variantAttrs.map((a) => <AttributeField key={a.id} attr={a} name={[f.name, "attributes", a.label]} />)}
            <Form.Item name={[f.name, "batchNumber"]} label="Batch / lot (food, cosmetics)"><Input maxLength={40} placeholder="Optional" /></Form.Item>
            <Form.Item name={[f.name, "expiresOn"]} label="Best before" extra="Taken off sale automatically after this date." rules={[{ pattern: /^\d{4}-\d{2}-\d{2}$/, message: "YYYY-MM-DD" }]}><Input type="date" /></Form.Item>
          </div> }}
          columns={[
            { title: "Variant", width: 190, render: (_: unknown, f) => { const v = variants[f.name] ?? {} as FormVariant; const miss = missingRequired(v); return <>
              <Form.Item name={[f.name, "title"]} rules={[{ required: true, message: "Name it", max: 120 }]} style={{ marginBottom: 0 }}><Input size="small" placeholder="e.g. 500 g" /></Form.Item>
              {miss.length > 0 && <Tooltip title={`Open the row to fill in: ${miss.join(", ")}`}><Tag color="red" style={{ marginTop: 4 }}>Needs {miss.join(", ")}</Tag></Tooltip>}
            </>; } },
            { title: "SKU", width: 170, render: (_: unknown, f) => <Form.Item name={[f.name, "sku"]} rules={[{ required: true, pattern: /^[A-Za-z0-9._-]{1,64}$/, message: "Letters, digits, . _ - (max 64)" }]} style={{ marginBottom: 0 }}><Input size="small" /></Form.Item> },
            { title: rule?.mode === "markup" ? "You get ₹" : "Price ₹", width: 120, render: (_: unknown, f) => <Form.Item name={[f.name, "price"]} rules={[{ required: true, message: "Price" }]} extra={rule && <PriceHint name={f.name} rule={rule} />} style={{ marginBottom: 0 }}><InputNumber size="small" min={0} precision={2} style={{ width: "100%" }} /></Form.Item> },
            { title: "MRP ₹", width: 110, render: (_: unknown, f) => <Form.Item name={[f.name, "compareAtPrice"]} dependencies={[["variants", f.name, "price"]]} style={{ marginBottom: 0 }}
              rules={[({ getFieldValue }) => ({ validator: async (_, mrp) => { const price = getFieldValue(["variants", f.name, "price"]); if (mrp && price && mrp < price) throw new Error("Below price"); } })]}><InputNumber size="small" min={0} precision={2} placeholder="—" style={{ width: "100%" }} /></Form.Item> },
            { title: "Stock", width: 90, render: (_: unknown, f) => <Form.Item name={[f.name, "stock"]} rules={[{ required: true, message: "Stock" }]} style={{ marginBottom: 0 }}><InputNumber size="small" min={0} max={1000000} precision={0} style={{ width: "100%" }} /></Form.Item> },
            { title: "Image", width: 64, render: (_: unknown, f) => { const url = variants[f.name]?.imageUrl; return <ImagePicker gallery={gallery} value={url} onPick={(u) => form.setFieldValue(["variants", f.name, "imageUrl"], u)}>
              <button type="button" className="variant-thumb" aria-label="Variant image">{url ? <img src={url} alt="" /> : <FiImage />}</button>
            </ImagePicker>; } },
            { title: "On sale", width: 70, render: (_: unknown, f) => <Form.Item name={[f.name, "isActive"]} valuePropName="checked" style={{ marginBottom: 0 }}><Switch size="small" /></Form.Item> },
            { title: "", width: 40, render: (_: unknown, f) => fields.length > 1 && <Button size="small" type="text" danger aria-label="Remove variant" icon={<FiTrash2 />} onClick={() => { remove(f.name); setSelected((s) => s.filter((k) => k !== f.key)); }} /> },
          ]} />
        <Button block type="dashed" icon={<FiPlus />} style={{ marginTop: 8 }} onClick={() => add({ ...emptyVariant, price: variants[0]?.price, compareAtPrice: variants[0]?.compareAtPrice ?? null })}>Add variant by hand</Button>
        <Form.ErrorList errors={errors} />
      </>;
    }}
  </Form.List>;
}

/** Picks one of the product's own images for a variant (the API only accepts gallery images). */
function ImagePicker({ gallery, value, onPick, children }: { gallery: string[]; value?: string | null; onPick: (url: string | null) => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pick = (u: string | null) => { onPick(u); setOpen(false); };
  return <Popover open={open} onOpenChange={setOpen} title="Image for this variant" content={gallery.length ? <div className="variant-gallery">
    <button type="button" className={!value ? "variant-thumb on" : "variant-thumb"} onClick={() => pick(null)} title="Use the cover image">Cover</button>
    {gallery.map((u) => <button key={u} type="button" className={value === u ? "variant-thumb on" : "variant-thumb"} onClick={() => pick(u)}><img src={u} alt="" /></button>)}
  </div> : <p className="modal-copy" style={{ margin: 0, maxWidth: 220 }}>Upload product images first (section 3), then pick which one shows for this variant.</p>}>{children}</Popover>;
}

/** "Customers pay ₹600" (markup) or "You receive ≈ ₹540" (commission) under one variant's price. */
function PriceHint({ name, rule }: { name: number; rule: CommissionRuleView }) {
  const form = Form.useFormInstance();
  const price = Form.useWatch(["variants", name, "price"], form) as number | undefined;
  const mrp = Form.useWatch(["variants", name, "compareAtPrice"], form) as number | null | undefined;
  if (!price) return null;
  const paise = Math.round(price * 100); const mrpPaise = mrp ? Math.round(mrp * 100) : null;
  const rupees = (p: number) => `₹${(p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  if (rule.mode === "markup") {
    const customer = commissionMath.customerPrice(rule, paise, mrpPaise);
    const capped = mrpPaise && customer === mrpPaise && customer < paise + commissionMath.margin(rule, paise);
    return <span>Pays {rupees(customer)}{capped ? " (MRP cap)" : ""}</span>;
  }
  return <span>You get ≈ {rupees(commissionMath.sellerReceives(rule, paise))}</span>;
}

/** One category attribute as a form field (product details or a variant option). */
export function AttributeField({ attr, name }: { attr: CategoryAttribute; name: (string | number)[] }) {
  const label = `${attr.label}${attr.unit ? ` (${attr.unit})` : ""}`;
  const rules = attr.required ? [{ required: true, message: `${attr.label} is required for this category` }] : [];
  return <Form.Item name={name} label={label} rules={rules}>
    {attr.type === "select" ? <Select allowClear options={attr.options.map((o) => ({ value: o, label: o }))} />
      : attr.type === "boolean" ? <Select allowClear options={[{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }]} />
      : <Input inputMode={attr.type === "number" ? "decimal" : undefined} maxLength={200} />}
  </Form.Item>;
}

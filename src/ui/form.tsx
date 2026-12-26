"use client";
/* eslint-disable @typescript-eslint/no-explicit-any -- form values are dynamic by nature (same contract as antd's Form). */
import { cloneElement, createContext, isValidElement, useContext, useEffect, useId, useReducer, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { cx } from "./util";

/* ---------------------------------------------------------------- paths & values */

export type NamePath = string | number | readonly (string | number)[];
type Path = (string | number)[];
const toPath = (n: NamePath): Path => (Array.isArray(n) ? [...n] : [n as string | number]);
const keyOf = (p: Path) => JSON.stringify(p);
const getIn = (obj: any, p: Path) => p.reduce((o, k) => (o == null ? undefined : o[k]), obj);
const setIn = (obj: any, p: Path, v: any): any => {
  if (!p.length) return v;
  const [k, ...rest] = p;
  const base = obj ?? (typeof k === "number" ? [] : {});
  const copy = Array.isArray(base) ? [...base] : { ...base };
  copy[k as any] = setIn(base[k as any], rest, v);
  return copy;
};
const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype;
/** Deep merge of plain objects; arrays, dates and dayjs values are replaced, never merged. */
const merge = (a: any, b: any): any => {
  if (!isPlain(a) || !isPlain(b)) return b;
  const out: Record<string, unknown> = { ...a };
  for (const k of Object.keys(b)) out[k] = merge(a[k], b[k]);
  return out;
};
const startsWith = (p: Path, prefix: Path) => prefix.length <= p.length && prefix.every((k, i) => p[i] === k);

/* ---------------------------------------------------------------- rules */

export interface Rule {
  required?: boolean;
  message?: ReactNode;
  type?: "string" | "number" | "integer" | "float" | "boolean" | "email" | "url" | "array" | "object" | "date" | "enum";
  min?: number;
  max?: number;
  len?: number;
  pattern?: RegExp;
  whitespace?: boolean;
  enum?: unknown[];
  transform?: (value: any) => any;
  validator?: (rule: Rule, value: any) => Promise<unknown> | void;
  warningOnly?: boolean;
}
export type RuleRender = (form: FormInstance) => Rule;
export type FormRule = Rule | RuleRender;

const isEmpty = (v: unknown, whitespace?: boolean) =>
  v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0) || (whitespace && typeof v === "string" && !v.trim());
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const labelText = (label: ReactNode) => (typeof label === "string" && label ? label.replace(/\s*\(.*\)\s*$/, "") : "This field");

async function runRules(rules: FormRule[], raw: any, label: ReactNode, form: FormInstance): Promise<ReactNode[]> {
  const errors: ReactNode[] = [];
  for (const r of rules) {
    const rule = typeof r === "function" ? r(form) : r;
    const value = rule.transform ? rule.transform(raw) : raw;
    const fail = (fallback: string) => errors.push(rule.message ?? fallback);
    const empty = isEmpty(value, rule.whitespace);
    if (rule.required && empty) { fail(`${labelText(label)} is required`); continue; }
    if (!empty) {
      const t = rule.type;
      if (t === "email" && !(typeof value === "string" && EMAIL.test(value))) { fail("Enter a valid email address"); continue; }
      if (t === "url") { try { new URL(String(value)); } catch { fail("Enter a valid URL"); continue; } }
      if ((t === "number" || t === "float") && (typeof value !== "number" || !Number.isFinite(value))) { fail("Enter a number"); continue; }
      if (t === "integer" && !Number.isInteger(value)) { fail("Enter a whole number"); continue; }
      if (t === "array" && !Array.isArray(value)) { fail("Choose at least one"); continue; }
      if (t === "enum" && rule.enum && !rule.enum.includes(value)) { fail("Choose one of the options"); continue; }
      const numeric = typeof value === "number";
      const size = numeric ? value : typeof value === "string" || Array.isArray(value) ? value.length : undefined;
      const unit = Array.isArray(value) ? "items" : "characters";
      if (size !== undefined) {
        if (rule.len !== undefined && size !== rule.len) { fail(numeric ? `Must be ${rule.len}` : `Must be exactly ${rule.len} ${unit}`); continue; }
        if (rule.min !== undefined && size < rule.min) { fail(numeric ? `Must be at least ${rule.min}` : `Must be at least ${rule.min} ${unit}`); continue; }
        if (rule.max !== undefined && size > rule.max) { fail(numeric ? `Must be at most ${rule.max}` : `Must be at most ${rule.max} ${unit}`); continue; }
      }
      if (rule.pattern && typeof value === "string" && !rule.pattern.test(value)) { fail("Invalid format"); continue; }
    }
    if (rule.validator) {
      try { await rule.validator(rule, value); } catch (e) { errors.push(rule.message ?? (e instanceof Error ? e.message : String(e ?? "Invalid value"))); }
    }
  }
  return errors;
}

/* ---------------------------------------------------------------- store */

export interface FieldData { name: NamePath; value?: any; errors?: ReactNode[] }
export interface ValidateErrorEntity<T = any> { outOfDate?: boolean; values: T; errorFields: { name: Path; errors: ReactNode[] }[] }

interface FieldMeta { path: Path; rules: () => FormRule[]; label: ReactNode; deps: Path[]; count: number; isList?: boolean }
interface Callbacks { onFinish?: (values: any) => void; onFinishFailed?: (e: ValidateErrorEntity) => void; onValuesChange?: (changed: any, all: any) => void }

const NO_ERRORS: ReactNode[] = [];

export class FormStore<T = any> {
  values: any = {};
  private initial: any = {};
  private errors = new Map<string, ReactNode[]>();
  private validations = new WeakMap<FieldMeta, symbol>();
  private touched = new Set<string>();
  private fields = new Map<string, FieldMeta>();
  private listeners = new Set<() => void>();
  callbacks: Callbacks = {};
  /** Set by <Form> so a failed submit can scroll the first error into view. */
  root: HTMLFormElement | null = null;

  subscribe = (l: () => void) => { this.listeners.add(l); return () => { this.listeners.delete(l); }; };
  private emit = () => this.listeners.forEach((l) => l());

  /** Called when a <Form> mounts: its initialValues become the reset target; values already set win. */
  init = (initialValues: any) => { this.initial = merge(this.initial, initialValues ?? {}); this.values = merge(initialValues ?? {}, this.values); };
  initField = (path: Path, value: any) => {
    if (value === undefined) return;
    this.initial = setIn(this.initial, path, value);
    if (getIn(this.values, path) === undefined) this.values = setIn(this.values, path, value);
  };

  register = (meta: Omit<FieldMeta, "count">) => {
    const k = keyOf(meta.path);
    const prev = this.fields.get(k);
    this.fields.set(k, { ...meta, count: (prev?.count ?? 0) + 1 });
    return () => {
      const cur = this.fields.get(k);
      if (!cur) return;
      if (cur.count <= 1) { this.fields.delete(k); this.errors.delete(k); } else cur.count--;
    };
  };

  getFieldValue = (name: NamePath) => getIn(this.values, toPath(name));
  getFieldsValue = (names?: NamePath[] | true): T => {
    if (names === true) return this.values;
    const paths = names ? names.map(toPath) : [...this.fields.values()].map((f) => f.path);
    return paths.reduce((acc, p) => setIn(acc, p, getIn(this.values, p)), {} as any);
  };
  getFieldError = (name: NamePath): ReactNode[] => this.errors.get(keyOf(toPath(name))) ?? NO_ERRORS;
  isFieldsTouched = () => this.touched.size > 0;
  isFieldTouched = (name: NamePath) => this.touched.has(keyOf(toPath(name)));

  private replaceValues(next: any) {
    for (const [key, field] of this.fields) {
      if ([field.path, ...field.deps].some(path => !Object.is(getIn(this.values, path), getIn(next, path)))) {
        this.validations.delete(field);
        this.errors.delete(key);
      }
    }
    this.values = next;
  }

  setFieldValue = (name: NamePath, value: any) => { this.replaceValues(setIn(this.values, toPath(name), value)); this.emit(); };
  setFieldsValue = (values: any) => { this.replaceValues(merge(this.values, values ?? {})); this.emit(); };
  setFields = (list: FieldData[]) => {
    for (const f of list) {
      const p = toPath(f.name);
      if ("value" in f) this.replaceValues(setIn(this.values, p, f.value));
      const field = this.fields.get(keyOf(p));
      if (field) this.validations.delete(field);
      if (f.errors) this.errors.set(keyOf(p), f.errors);
    }
    this.emit();
  };
  resetFields = (names?: NamePath[]) => {
    if (!names) { this.validations = new WeakMap(); this.values = this.initial; this.errors.clear(); this.touched.clear(); }
    else for (const n of names) {
      const p = toPath(n);
      this.errors.delete(keyOf(p));
      this.touched.delete(keyOf(p));
      this.replaceValues(setIn(this.values, p, getIn(this.initial, p)));
      for (const [key, field] of this.fields) {
        if (startsWith(field.path, p)) {
          this.validations.delete(field);
          this.errors.delete(key);
          this.touched.delete(key);
        }
      }
    }
    this.emit();
  };

  /** A user edit: store it, then validate the field and any touched field that depends on it. */
  change = (path: Path, value: any) => {
    this.values = setIn(this.values, path, value);
    this.touched.add(keyOf(path));
    this.emit();
    this.callbacks.onValuesChange?.(setIn({}, path, value), this.values);
    void this.validatePaths([path], false);
    const dependents = [...this.fields.values()].filter((f) => this.touched.has(keyOf(f.path)) && f.deps.some((d) => startsWith(path, d) || startsWith(d, path)));
    if (dependents.length) void this.validatePaths(dependents.map((f) => f.path), false);
  };

  private validatePaths = async (paths: Path[], all: boolean) => {
    const metas = all ? [...this.fields.values()] : paths.map((p) => this.fields.get(keyOf(p))).filter((m): m is FieldMeta => !!m);
    const token = Symbol();
    for (const field of metas) this.validations.set(field, token);
    const results = await Promise.all(metas.map(async (m) => [m, await runRules(m.rules(), getIn(this.values, m.path), m.label, this as FormInstance)] as const));
    for (const [field, errors] of results) {
      const key = keyOf(field.path);
      if (this.fields.get(key) !== field || this.validations.get(field) !== token) continue;
      if (errors.length) this.errors.set(key, errors);
      else this.errors.delete(key);
    }
    this.emit();
    return {
      errorFields: results.filter(([, e]) => e.length).map(([m, errors]) => ({ name: m.path, errors })),
      superseded: metas.some(field => this.validations.get(field) !== token),
    };
  };

  validateFields = async (names?: NamePath[]): Promise<T> => {
    const snapshot = this.values;
    const fields = [...this.fields.values()];
    const { errorFields, superseded } = await this.validatePaths(names ? names.map(toPath) : [], !names);
    // Never submit new or remounted fields against the previous record's validation.
    const outOfDate = superseded || snapshot !== this.values || fields.length !== this.fields.size ||
      fields.some(field => this.fields.get(keyOf(field.path)) !== field);
    if (outOfDate || errorFields.length) throw { values: snapshot, errorFields, outOfDate } satisfies ValidateErrorEntity;
    return this.getFieldsValue(names);
  };

  submit = () => {
    this.validateFields().then(
      (values) => this.callbacks.onFinish?.(values),
      (e: ValidateErrorEntity) => {
        if (!e?.errorFields) throw e;
        if (e.outOfDate) return;
        this.callbacks.onFinishFailed?.(e);
        requestAnimationFrame(() => {
          const el = this.root?.querySelector<HTMLElement>(".ui-field.has-error");
          el?.scrollIntoView({ block: "center", behavior: "smooth" });
          el?.querySelector<HTMLElement>("input, textarea, select, button, [tabindex]")?.focus({ preventScroll: true });
        });
      },
    );
  };
}

export type FormInstance<T = any> = FormStore<T>;

/* ---------------------------------------------------------------- context */

interface FormCtx { store: FormStore; layout: "vertical" | "horizontal" | "inline"; requiredMark: boolean | "optional"; disabled?: boolean }
const Ctx = createContext<FormCtx | null>(null);
const ListPrefix = createContext<Path>([]);
const useFormCtx = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("Form.Item must be used inside <Form>");
  return c;
};

const same = (a: unknown, b: unknown) =>
  Object.is(a, b) || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => Object.is(v, b[i])));

/** Re-render when the selected slice of the store changes (arrays are compared item by item). */
function useStoreSelect<S>(store: FormStore, select: () => S, always = false) {
  const [, force] = useReducer((n: number) => n + 1, 0);
  const latest = useRef(select);
  latest.current = select;
  const last = useRef<S>(select());
  last.current = select();
  useEffect(() => store.subscribe(() => {
    if (always) { force(); return; }
    const next = latest.current();
    if (!same(next, last.current)) { last.current = next; force(); }
  }), [store, always]);
}

/* ---------------------------------------------------------------- <Form> */

export interface FormProps<T = any> {
  form?: FormInstance<T>;
  layout?: "vertical" | "horizontal" | "inline";
  initialValues?: Partial<T> | Record<string, unknown>;
  onFinish?: (values: T) => void;
  onFinishFailed?: (e: ValidateErrorEntity<T>) => void;
  onValuesChange?: (changed: any, all: T) => void;
  requiredMark?: boolean | "optional";
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  autoComplete?: string;
  id?: string;
  name?: string;
}

function FormRoot<T = any>({ form, layout = "horizontal", initialValues, onFinish, onFinishFailed, onValuesChange, requiredMark = true, disabled, className, style, children, autoComplete, id, name }: FormProps<T>) {
  const [own] = useState(() => new FormStore<T>());
  const store = (form ?? own) as FormStore;
  const inited = useRef(false);
  if (!inited.current) { inited.current = true; store.init(initialValues); }
  store.callbacks = { onFinish, onFinishFailed, onValuesChange };
  return (
    <Ctx.Provider value={{ store, layout, requiredMark, disabled }}>
      <form ref={(el) => { store.root = el; }} id={id} name={name} noValidate autoComplete={autoComplete} className={cx("ui-form", `ui-form-${layout}`, className)} style={style}
        onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); store.submit(); }}
        onReset={(e) => { e.preventDefault(); store.resetFields(); }}>
        {disabled ? <fieldset disabled className="ui-form-fieldset">{children}</fieldset> : children}
      </form>
    </Ctx.Provider>
  );
}

/* ---------------------------------------------------------------- <Form.Item> */

export interface FormItemProps {
  name?: NamePath;
  label?: ReactNode;
  rules?: FormRule[];
  extra?: ReactNode;
  help?: ReactNode;
  valuePropName?: string;
  getValueFromEvent?: (...args: any[]) => any;
  normalize?: (value: any, prev: any, all: any) => any;
  dependencies?: NamePath[];
  shouldUpdate?: boolean | ((prev: any, next: any) => boolean);
  noStyle?: boolean;
  hasFeedback?: boolean;
  initialValue?: any;
  required?: boolean;
  tooltip?: ReactNode;
  className?: string;
  style?: CSSProperties;
  htmlFor?: string;
  children?: ReactNode | ((form: FormInstance) => ReactNode);
}

const defaultGetValue = (valuePropName: string, ...args: any[]) => {
  const e = args[0];
  if (e && typeof e === "object" && "target" in e && e.target && typeof e.target === "object" && valuePropName in e.target) return e.target[valuePropName];
  return e;
};

function FormItem({ name, label, rules, extra, help, valuePropName = "value", getValueFromEvent, normalize, dependencies, shouldUpdate, noStyle, initialValue, required, tooltip, className, style, htmlFor, children }: FormItemProps) {
  const { store, requiredMark, layout } = useFormCtx();
  const prefix = useContext(ListPrefix);
  const path = name === undefined ? null : [...prefix, ...toPath(name)];
  const pathKey = path ? keyOf(path) : "";
  const autoId = useId();
  const fieldId = path ? `f_${path.join("_")}_${autoId.replace(/:/g, "")}` : undefined;
  const rulesRef = useRef(rules ?? []);
  rulesRef.current = rules ?? [];
  const deps = (dependencies ?? []).map(toPath);
  const depsKey = JSON.stringify(deps);

  // Seed Form.Item initialValue before the first read.
  const seeded = useRef(false);
  if (!seeded.current && path) { seeded.current = true; store.initField(path, initialValue); }

  useEffect(() => {
    if (!path) return;
    return store.register({ path, rules: () => rulesRef.current, label, deps: JSON.parse(depsKey) });
  }, [store, pathKey, depsKey]); // eslint-disable-line react-hooks/exhaustive-deps -- path/deps are compared by key

  const renderAlways = Boolean(shouldUpdate) || typeof children === "function";
  useStoreSelect(store, () => [...(path ? [getIn(store.values, path), store.getFieldError(path)] : []), ...deps.map((d) => getIn(store.values, d))], renderAlways);
  const errors = path ? store.getFieldError(path) : [];

  const isRequired = required ?? rulesRef.current.some((r) => typeof r !== "function" && r.required);
  let control: ReactNode;
  if (typeof children === "function") control = children(store as FormInstance);
  else if (path && isValidElement(children)) {
    const child = children as ReactElement<Record<string, any>>;
    const value = getIn(store.values, path);
    control = cloneElement(child, {
      [valuePropName]: value,
      "aria-required": isRequired || child.props["aria-required"],
      "aria-describedby": [child.props["aria-describedby"], errors.length ? fieldId + "_error" : help && !noStyle ? fieldId + "_help" : null, extra && !noStyle ? fieldId + "_extra" : null].filter(Boolean).join(" ") || undefined,
      id: child.props.id ?? fieldId,
      "aria-invalid": errors.length ? true : child.props["aria-invalid"],
      onChange: (...args: any[]) => {
        child.props.onChange?.(...args);
        let next = getValueFromEvent ? getValueFromEvent(...args) : defaultGetValue(valuePropName, ...args);
        if (normalize) next = normalize(next, value, store.values);
        store.change(path, next);
      },
    });
  } else if (!path && isValidElement(children) && children.type !== FormItem && !(children.props as Record<string, any>).id && label) {
    // A label-only row (e.g. a read-only value): give the control an id so the label is attached to it.
    control = cloneElement(children as ReactElement<Record<string, any>>, { id: `f_${autoId.replace(/:/g, "")}` });
  } else control = children as ReactNode;

  if (noStyle) return <>{control}{errors.length > 0 && <div id={fieldId + "_error"} className="ui-field-error" role="alert">{errors[0]}</div>}</>;
  return (
    <div className={cx("ui-field", errors.length > 0 && "has-error", layout === "inline" && "ui-field-inline", className)} style={style}>
      {label !== undefined && label !== null && label !== "" && (
        <label className="ui-field-label" htmlFor={htmlFor ?? (isValidElement(children) ? ((children.props as Record<string, any>).id ?? fieldId ?? (children.type !== FormItem ? `f_${autoId.replace(/:/g, "")}` : undefined)) : undefined)}>
          <span>{label}</span>
          {isRequired && requiredMark === true && <span className="ui-field-req" aria-hidden>*</span>}
          {!isRequired && requiredMark === "optional" && <span className="ui-field-optional">(optional)</span>}
          {tooltip && <span className="ui-field-tip" title={typeof tooltip === "string" ? tooltip : undefined}>?</span>}
        </label>
      )}
      <div className="ui-field-control">{control}</div>
      {errors.length > 0 && <div id={fieldId + "_error"} className="ui-field-error" role="alert">{errors[0]}</div>}
      {help && !errors.length && <div id={fieldId && fieldId + "_help"} className="ui-field-extra">{help}</div>}
      {extra && <div id={fieldId && fieldId + "_extra"} className="ui-field-extra">{extra}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- <Form.List> */

export interface FormListField { key: number; name: number }
export interface FormListOperation { add: (defaultValue?: any, index?: number) => void; remove: (index: number | number[]) => void; move: (from: number, to: number) => void }

function FormList({ name, rules, initialValue, children }: { name: NamePath; rules?: FormRule[]; initialValue?: any[]; children: (fields: FormListField[], op: FormListOperation, meta: { errors: ReactNode[] }) => ReactNode }) {
  const { store } = useFormCtx();
  const prefix = useContext(ListPrefix);
  const path = [...prefix, ...toPath(name)];
  const pathKey = keyOf(path);
  const seeded = useRef(false);
  if (!seeded.current) { seeded.current = true; store.initField(path, initialValue); }
  const rulesRef = useRef(rules ?? []);
  rulesRef.current = rules ?? [];
  useEffect(() => store.register({ path, rules: () => rulesRef.current, label: undefined, deps: [], isList: true }), [store, pathKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useStoreSelect(store, () => getIn(store.values, path));
  useStoreSelect(store, () => store.getFieldError(path));

  const list: any[] = getIn(store.values, path) ?? [];
  const keys = useRef<number[]>([]);
  const nextKey = useRef(0);
  while (keys.current.length < list.length) keys.current.push(nextKey.current++);
  if (keys.current.length > list.length) keys.current.length = list.length;

  const set = (next: any[]) => store.change(path, next);
  const op: FormListOperation = {
    add: (dv, index) => {
      const next = [...list];
      const k = nextKey.current++;
      if (index === undefined || index >= next.length) { next.push(dv); keys.current.push(k); } else { next.splice(index, 0, dv); keys.current.splice(index, 0, k); }
      set(next);
    },
    remove: (index) => {
      const drop = new Set(Array.isArray(index) ? index : [index]);
      keys.current = keys.current.filter((_, i) => !drop.has(i));
      set(list.filter((_, i) => !drop.has(i)));
    },
    move: (from, to) => {
      const next = [...list]; const [v] = next.splice(from, 1); next.splice(to, 0, v);
      const [k] = keys.current.splice(from, 1); keys.current.splice(to, 0, k);
      set(next);
    },
  };
  const fields = list.map((_, i) => ({ key: keys.current[i], name: i }));
  return <ListPrefix.Provider value={path}>{children(fields, op, { errors: store.getFieldError(path) })}</ListPrefix.Provider>;
}

function ErrorList({ errors }: { errors?: ReactNode[] }) {
  if (!errors?.length) return null;
  return <div className="ui-field-error" role="alert">{errors.map((e, i) => <div key={i}>{e}</div>)}</div>;
}

/* ---------------------------------------------------------------- hooks */

function useForm<T = any>(form?: FormInstance<T>): [FormInstance<T>] {
  const [own] = useState(() => new FormStore<T>());
  return [form ?? own];
}

function useWatch<V = any>(name: NamePath, form?: FormInstance): V {
  const ctx = useContext(Ctx);
  const store = (form ?? ctx?.store) as FormStore | undefined;
  if (!store) throw new Error("Form.useWatch needs a form instance or a surrounding <Form>");
  const path = toPath(name);
  useStoreSelect(store, () => getIn(store.values, path));
  return getIn(store.values, path);
}

function useFormInstance<T = any>(): FormInstance<T> { return useFormCtx().store as FormInstance<T>; }

type FormType = typeof FormRoot & {
  Item: typeof FormItem; List: typeof FormList; ErrorList: typeof ErrorList;
  useForm: typeof useForm; useWatch: typeof useWatch; useFormInstance: typeof useFormInstance;
};
export const Form = FormRoot as FormType;
Form.Item = FormItem;
Form.List = FormList;
Form.ErrorList = ErrorList;
Form.useForm = useForm;
Form.useWatch = useWatch;
Form.useFormInstance = useFormInstance;

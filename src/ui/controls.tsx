"use client";
/* eslint-disable @typescript-eslint/no-explicit-any -- option values are user data of any type (same contract as antd). */
import { Children, createContext, Fragment, isValidElement, useContext, useEffect, useId, useMemo, useRef, useState, type ButtonHTMLAttributes, type ChangeEvent, type CSSProperties, type InputHTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import { Popover } from "radix-ui";
import { FiCheck, FiChevronDown, FiChevronLeft, FiChevronRight, FiEye, FiEyeOff, FiLoader, FiSearch, FiStar, FiX } from "react-icons/fi";
import { cx, type Size } from "./util";

/* ================================================================ Button */

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  type?: "primary" | "default" | "dashed" | "text" | "link";
  htmlType?: "button" | "submit" | "reset";
  danger?: boolean;
  ghost?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  iconPlacement?: "start" | "end";
  size?: Size;
  href?: string;
  target?: string;
  rel?: string;
  download?: string | boolean;
  block?: boolean;
  shape?: "default" | "circle" | "round";
  ref?: Ref<HTMLButtonElement & HTMLAnchorElement>;
}

export function Button({ type = "default", htmlType = "button", danger, ghost, loading, icon, iconPlacement = "start", size = "middle", href, target, rel, download, block, shape = "default", className, children, disabled, onClick, ref, ...rest }: ButtonProps) {
  const iconOnly = !!icon && (children === undefined || children === null || children === false || children === "");
  const cls = cx("ui-btn", `ui-btn-${type}`, danger && "ui-btn-danger", ghost && "ui-btn-ghost", size !== "middle" && `ui-btn-${size}`, block && "ui-btn-block",
    shape !== "default" && `ui-btn-${shape}`, iconOnly && "ui-btn-icon-only", loading && "is-loading", className);
  const glyph = loading ? <FiLoader className="ui-spin-icon" aria-hidden /> : icon;
  const inner = <>{glyph && iconPlacement === "start" && <span className="ui-btn-icon">{glyph}</span>}{!iconOnly && children !== undefined && <span className="ui-btn-label">{children}</span>}{glyph && iconPlacement === "end" && <span className="ui-btn-icon">{glyph}</span>}</>;
  if (href !== undefined) {
    return <a ref={ref} href={disabled ? undefined : href} target={target} rel={rel ?? (target === "_blank" ? "noopener noreferrer" : undefined)} download={download} aria-disabled={disabled || undefined} className={cls}
      onClick={(e) => { if (disabled || loading) { e.preventDefault(); return; } onClick?.(e as never); }} {...(rest as Record<string, unknown>)}>{inner}</a>;
  }
  return <button ref={ref} type={htmlType} className={cls} disabled={disabled} aria-busy={loading || undefined} onClick={(e) => { if (loading) { e.preventDefault(); return; } onClick?.(e); }} {...rest}>{inner}</button>;
}

/* ================================================================ Input family */

/** Set an input's value the way a user would, so React's onChange fires for controlled and uncontrolled inputs alike. */
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "prefix"> {
  size?: Size;
  prefix?: ReactNode;
  suffix?: ReactNode;
  addonBefore?: ReactNode;
  addonAfter?: ReactNode;
  allowClear?: boolean;
  showCount?: boolean;
  status?: "error" | "warning" | "";
  variant?: "outlined" | "filled" | "borderless";
  onPressEnter?: (e: KeyboardEvent<HTMLInputElement>) => void;
  onClear?: () => void;
  ref?: Ref<HTMLInputElement>;
}

// Form fields pass value even when cleared. Only an omitted prop enables local state.
function InputBase(props: InputProps) {
  const { size = "middle", prefix, suffix, addonBefore, addonAfter, allowClear, showCount, status, variant, onPressEnter, onClear, className, style, value, onKeyDown, ref, ...rest } = props;
  const inner = useRef<HTMLInputElement | null>(null);
  const controlled = "value" in props;
  const [len, setLen] = useState(String(value ?? rest.defaultValue ?? "").length);
  const shownLen = controlled ? String(value ?? "").length : len;
  const invalid = status === "error" || rest["aria-invalid"] === true || rest["aria-invalid"] === "true";
  const field = (
    <span className={cx("ui-input", size !== "middle" && `ui-input-${size}`, invalid && "is-invalid", rest.disabled && "is-disabled", variant === "filled" && "ui-input-filled", variant === "borderless" && "ui-input-borderless", !addonBefore && !addonAfter && className)} style={!addonBefore && !addonAfter ? style : undefined}>
      {prefix && <span className="ui-input-affix">{prefix}</span>}
      <input
        ref={(el) => { inner.current = el; if (typeof ref === "function") ref(el); else if (ref) ref.current = el; }}
        {...rest}
        {...(controlled ? { value: (value ?? "") as string } : {})}
        onChange={(e) => { setLen(e.target.value.length); rest.onChange?.(e); }}
        onKeyDown={(e) => { if (e.key === "Enter") onPressEnter?.(e); onKeyDown?.(e); }}
      />
      {allowClear && shownLen > 0 && !rest.disabled && !rest.readOnly && (
        <button type="button" className="ui-input-clear" aria-label="Clear" tabIndex={-1} onClick={() => { if (inner.current) setNativeValue(inner.current, ""); onClear?.(); inner.current?.focus(); }}><FiX /></button>
      )}
      {showCount && <span className="ui-input-count">{rest.maxLength ? `${shownLen} / ${rest.maxLength}` : shownLen}</span>}
      {suffix && <span className="ui-input-affix">{suffix}</span>}
    </span>
  );
  if (!addonBefore && !addonAfter) return field;
  return <span className={cx("ui-input-group", className)} style={style}>{addonBefore && <span className="ui-input-addon">{addonBefore}</span>}{field}{addonAfter && <span className="ui-input-addon">{addonAfter}</span>}</span>;
}

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> { showCount?: boolean; autoSize?: boolean | { minRows?: number; maxRows?: number }; status?: "error" | "warning" | ""; ref?: Ref<HTMLTextAreaElement> }
function TextArea(props: TextAreaProps) {
  const { showCount, autoSize, status, className, style, value, rows = 4, ref, ...rest } = props;
  const controlled = "value" in props;
  const [len, setLen] = useState(String(value ?? rest.defaultValue ?? "").length);
  const shownLen = controlled ? String(value ?? "").length : len;
  const invalid = status === "error" || rest["aria-invalid"] === true || rest["aria-invalid"] === "true";
  const auto = autoSize ? (typeof autoSize === "object" ? autoSize : {}) : null;
  return (
    <span className={cx("ui-textarea", invalid && "is-invalid", className)} style={style}>
      <textarea ref={ref} rows={auto?.minRows ?? rows} {...rest} {...(controlled ? { value: (value ?? "") as string } : {})}
        className={cx(auto && "ui-autosize")} style={auto?.maxRows ? { maxHeight: `${auto.maxRows * 1.6 + 1.2}em` } : undefined}
        onChange={(e) => { setLen(e.target.value.length); rest.onChange?.(e); }} />
      {showCount && <span className="ui-input-count">{rest.maxLength ? `${shownLen} / ${rest.maxLength}` : shownLen}</span>}
    </span>
  );
}

function Password({ visibilityToggle = true, ...props }: InputProps & { visibilityToggle?: boolean }) {
  const [show, setShow] = useState(false);
  return <InputBase {...props} type={show ? "text" : "password"}
    suffix={visibilityToggle ? <button type="button" className="ui-input-eye" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} onClick={() => setShow((s) => !s)}>{show ? <FiEyeOff /> : <FiEye />}</button> : props.suffix} />;
}

function Search({ onSearch, enterButton, loading, ...props }: InputProps & { onSearch?: (value: string) => void; enterButton?: ReactNode; loading?: boolean }) {
  const ref = useRef<HTMLInputElement | null>(null);
  const run = () => onSearch?.(ref.current?.value ?? "");
  return (
    <span className={cx("ui-search", props.className)} style={props.style}>
      <InputBase {...props} className={undefined} style={undefined} ref={ref} type="search" prefix={props.prefix ?? <FiSearch aria-hidden />} onPressEnter={(e) => { run(); props.onPressEnter?.(e); }}
        onClear={() => { onSearch?.(""); props.onClear?.(); }} />
      {enterButton !== undefined && enterButton !== false && <Button type="primary" loading={loading} onClick={run}>{enterButton === true ? <FiSearch /> : enterButton}</Button>}
    </span>
  );
}

type InputType = typeof InputBase & { TextArea: typeof TextArea; Password: typeof Password; Search: typeof Search };
export const Input = InputBase as InputType;
Input.TextArea = TextArea;
Input.Password = Password;
Input.Search = Search;

/* ================================================================ InputNumber */

export interface InputNumberProps extends Omit<InputProps, "value" | "defaultValue" | "onChange" | "type" | "min" | "max" | "step"> {
  value?: number | null;
  defaultValue?: number | null;
  onChange?: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
}

const fmt = (n: number | null | undefined, precision?: number) => (n === null || n === undefined || Number.isNaN(n) ? "" : precision !== undefined ? n.toFixed(precision) : String(n));

export function InputNumber(props: InputNumberProps) {
  const { value, defaultValue, onChange, min, max, step = 1, precision, onBlur, className, style, ...rest } = props;
  const controlled = "value" in props;
  const [text, setText] = useState(() => fmt(controlled ? value : defaultValue, precision));
  const lastEmitted = useRef<number | null | undefined>(controlled ? value : defaultValue);
  // Follow outside changes (form reset, setFieldsValue) without clobbering what the user is typing.
  useEffect(() => {
    if (controlled && !Object.is(value, lastEmitted.current)) { lastEmitted.current = value; setText(fmt(value, precision)); }
  }, [value, controlled, precision]);
  const emit = (n: number | null) => { lastEmitted.current = n; onChange?.(n); };
  const parse = (t: string) => { const cleaned = t.replace(/[,\s₹]/g, ""); if (cleaned === "" || cleaned === "-") return null; const n = Number(cleaned); return Number.isFinite(n) ? n : undefined; };
  const clamp = (n: number) => { let v = n; if (min !== undefined && v < min) v = min; if (max !== undefined && v > max) v = max; if (precision !== undefined) v = Number(v.toFixed(precision)); return v; };
  const bump = (dir: 1 | -1) => { const cur = parse(text) ?? 0; const next = clamp(cur + dir * step); setText(fmt(next, precision)); emit(next); };
  return (
    <InputBase {...rest} className={cx("ui-number", className)} style={style} inputMode={precision === 0 ? "numeric" : "decimal"} value={text}
      onChange={(e) => { const t = e.target.value; if (!/^-?[\d,\s]*\.?\d*$/.test(t.replace("₹", ""))) return; setText(t); const n = parse(t); if (n !== undefined) emit(n); }}
      onKeyDown={(e) => { if (e.key === "ArrowUp") { e.preventDefault(); bump(1); } else if (e.key === "ArrowDown") { e.preventDefault(); bump(-1); } rest.onKeyDown?.(e); }}
      onBlur={(e) => { const n = parse(text); if (n === undefined) { setText(fmt(lastEmitted.current, precision)); } else if (n !== null) { const c = clamp(n); setText(fmt(c, precision)); if (c !== n) emit(c); } onBlur?.(e); }} />
  );
}

/* ================================================================ Switch */

export interface SwitchProps { checked?: boolean; defaultChecked?: boolean; onChange?: (checked: boolean, e: MouseEvent<HTMLButtonElement>) => void; size?: "small" | "default"; disabled?: boolean; loading?: boolean; checkedChildren?: ReactNode; unCheckedChildren?: ReactNode; title?: string; id?: string; className?: string; "aria-label"?: string; "aria-invalid"?: boolean }
export function Switch(props: SwitchProps) {
  const { checked, defaultChecked, onChange, size = "default", disabled, loading, checkedChildren, unCheckedChildren, className, ...rest } = props;
  const [own, setOwn] = useState(!!defaultChecked);
  const on = "checked" in props ? !!checked : own;
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled || loading} className={cx("ui-switch", on && "is-on", size === "small" && "ui-switch-small", loading && "is-loading", className)}
      onClick={(e) => { setOwn(!on); onChange?.(!on, e); }} {...rest}>
      <span className="ui-switch-knob">{loading && <FiLoader className="ui-spin-icon" />}</span>
      {(checkedChildren || unCheckedChildren) && <span className="ui-switch-text">{on ? checkedChildren : unCheckedChildren}</span>}
    </button>
  );
}

/* ================================================================ Checkbox */

interface CheckboxGroupCtx { value: any[]; toggle: (v: any) => void; disabled?: boolean }
const CheckboxGroupContext = createContext<CheckboxGroupCtx | null>(null);

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value"> { value?: any; indeterminate?: boolean; children?: ReactNode }
function CheckboxBase(props: CheckboxProps) {
  const { value, indeterminate, children, className, style, checked, onChange, disabled, ...rest } = props;
  const group = useContext(CheckboxGroupContext);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!indeterminate; }, [indeterminate]);
  const isChecked = group ? group.value.includes(value) : "checked" in props ? !!checked : undefined;
  return (
    <label className={cx("ui-check", (disabled || group?.disabled) && "is-disabled", className)} style={style}>
      <input ref={ref} type="checkbox" value={value === undefined || value === null ? undefined : String(value)} checked={isChecked} disabled={disabled || group?.disabled} onChange={(e) => { if (group) group.toggle(value); onChange?.(e); }} {...rest} />
      <span className="ui-check-box" aria-hidden><FiCheck /></span>
      {children !== undefined && <span className="ui-check-label">{children}</span>}
    </label>
  );
}

type Opt = string | number | { label: ReactNode; value: any; disabled?: boolean };
const normOpt = (o: Opt) => (typeof o === "object" ? o : { label: String(o), value: o, disabled: false });

function CheckboxGroup(props: { options?: Opt[]; value?: any[]; defaultValue?: any[]; onChange?: (v: any[]) => void; disabled?: boolean; className?: string; style?: CSSProperties; children?: ReactNode; id?: string }) {
  const { options, value, defaultValue, onChange, disabled, className, style, children } = props;
  const [own, setOwn] = useState<any[]>(defaultValue ?? []);
  const cur = "value" in props ? value ?? [] : own;
  const toggle = (v: any) => { const next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]; setOwn(next); onChange?.(next); };
  return (
    <CheckboxGroupContext.Provider value={{ value: cur, toggle, disabled }}>
      <div className={cx("ui-check-group", className)} style={style} role="group">
        {options ? options.map(normOpt).map((o) => <CheckboxBase key={String(o.value)} value={o.value} disabled={o.disabled}>{o.label}</CheckboxBase>) : children}
      </div>
    </CheckboxGroupContext.Provider>
  );
}
type CheckboxType = typeof CheckboxBase & { Group: typeof CheckboxGroup };
export const Checkbox = CheckboxBase as CheckboxType;
Checkbox.Group = CheckboxGroup;

/* ================================================================ Radio */

export interface RadioChangeEvent { target: { value: any; checked: boolean } }
interface RadioCtx { name: string; value: any; select: (v: any) => void; disabled?: boolean; button: boolean }
const RadioContext = createContext<RadioCtx | null>(null);

function RadioBase({ value, children, disabled, className, style }: { value?: any; children?: ReactNode; disabled?: boolean; className?: string; style?: CSSProperties }) {
  const g = useContext(RadioContext);
  const checked = g ? Object.is(g.value, value) : false;
  const off = disabled || g?.disabled;
  return (
    <label className={cx(g?.button ? "ui-radio-btn" : "ui-radio", checked && "is-checked", off && "is-disabled", className)} style={style}>
      <input type="radio" name={g?.name} value={value === undefined || value === null ? "" : String(value)} checked={checked} disabled={off} onChange={() => g?.select(value)} />
      {!g?.button && <span className="ui-radio-dot" aria-hidden />}
      <span className="ui-radio-label">{children}</span>
    </label>
  );
}

function RadioGroup(props: { options?: Opt[]; value?: any; defaultValue?: any; onChange?: (e: RadioChangeEvent) => void; disabled?: boolean; optionType?: "default" | "button"; buttonStyle?: "outline" | "solid"; className?: string; style?: CSSProperties; children?: ReactNode; id?: string; size?: Size }) {
  const { options, value, defaultValue, onChange, disabled, optionType, buttonStyle, className, style, children, id } = props;
  const name = useId();
  const [own, setOwn] = useState(defaultValue);
  const cur = "value" in props ? value : own;
  const button = optionType === "button" || Children.toArray(children).some((c) => isValidElement(c) && (c.type as unknown) === RadioButton);
  return (
    <RadioContext.Provider value={{ name, value: cur, disabled, button, select: (v) => { setOwn(v); onChange?.({ target: { value: v, checked: true } }); } }}>
      <div id={id} role="radiogroup" className={cx(button ? "ui-radio-buttons" : "ui-radio-group", buttonStyle === "solid" && "is-solid", className)} style={style}>
        {options ? options.map(normOpt).map((o) => <RadioBase key={String(o.value)} value={o.value} disabled={o.disabled}>{o.label}</RadioBase>) : children}
      </div>
    </RadioContext.Provider>
  );
}
const RadioButton = (p: Parameters<typeof RadioBase>[0]) => <RadioBase {...p} />;
type RadioType = typeof RadioBase & { Group: typeof RadioGroup; Button: typeof RadioButton };
export const Radio = RadioBase as RadioType;
Radio.Group = RadioGroup;
Radio.Button = RadioButton;

/* ================================================================ Segmented */

export type SegmentedOption = string | number | { label: ReactNode; value: any; icon?: ReactNode; disabled?: boolean; title?: string };
export function Segmented<V = any>(props: { options: SegmentedOption[]; value?: V; defaultValue?: V; onChange?: (v: V) => void; size?: Size; block?: boolean; className?: string; style?: CSSProperties; disabled?: boolean; id?: string }) {
  const { options, value, defaultValue, onChange, size = "middle", block, className, style, disabled } = props;
  const [own, setOwn] = useState(defaultValue ?? (normOpt(options[0] as Opt)?.value as V));
  const cur = "value" in props ? value : own;
  const ref = useRef<HTMLDivElement>(null);
  const opts = options.map((o) => (typeof o === "object" ? o : { label: String(o), value: o, icon: undefined, disabled: false, title: undefined }));
  const pick = (v: any) => { setOwn(v); onChange?.(v); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const enabled = opts.filter((o) => !o.disabled);
    const i = enabled.findIndex((o) => Object.is(o.value, cur));
    const next = enabled[(i + (e.key === "ArrowRight" ? 1 : -1) + enabled.length) % enabled.length];
    pick(next.value);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>("[aria-checked=true]")?.focus());
  };
  return (
    <div ref={ref} role="radiogroup" className={cx("ui-segmented", size !== "middle" && `ui-segmented-${size}`, block && "ui-segmented-block", className)} style={style} onKeyDown={onKey}>
      {opts.map((o) => {
        const on = Object.is(o.value, cur);
        return <button key={String(o.value)} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} title={o.title} disabled={disabled || o.disabled} className={cx("ui-segmented-item", on && "is-active")} onClick={() => pick(o.value)}>{o.icon}{o.label !== undefined && <span>{o.label}</span>}</button>;
      })}
    </div>
  );
}

/* ================================================================ Select */

export interface SelectGroup { label: ReactNode; options: SelectOption[]; value?: undefined }
export interface SelectOption { value: any; label?: ReactNode; disabled?: boolean; title?: string; /** text used for search when the label is not a string */ searchText?: string; /** shown in the box once selected (defaults to the label) */ display?: ReactNode; [k: string]: any }

export interface SelectProps {
  options?: (SelectOption | SelectGroup)[];
  value?: any;
  defaultValue?: any;
  onChange?: (value: any, option?: any) => void;
  mode?: "multiple" | "tags";
  showSearch?: boolean;
  allowClear?: boolean;
  loading?: boolean;
  disabled?: boolean;
  placeholder?: ReactNode;
  optionFilterProp?: string;
  filterOption?: boolean | ((input: string, option?: SelectOption) => boolean);
  onSearch?: (value: string) => void;
  maxCount?: number;
  tokenSeparators?: string[];
  notFoundContent?: ReactNode;
  popupMatchSelectWidth?: boolean | number;
  size?: Size;
  status?: "error" | "warning" | "";
  className?: string;
  style?: CSSProperties;
  id?: string;
  onBlur?: () => void;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean;
  "aria-describedby"?: string;
}

const textOf = (n: ReactNode): string => {
  if (n === null || n === undefined || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textOf).join("");
  if (isValidElement(n)) return textOf((n.props as { children?: ReactNode }).children);
  return "";
};

const isGroup = (o: SelectOption | SelectGroup): o is SelectGroup => Array.isArray((o as SelectGroup).options);

export function Select(props: SelectProps) {
  const { options: rawOptions = [], value, defaultValue, onChange, mode, showSearch, allowClear, loading, disabled, placeholder, optionFilterProp, filterOption, onSearch, maxCount, tokenSeparators, notFoundContent, popupMatchSelectWidth = true, size = "middle", status, className, style, id, onBlur, ...aria } = props;
  // Grouped options are flattened; each option remembers its group so the list can show headings.
  const options = useMemo(() => rawOptions.flatMap((o) => (isGroup(o) ? o.options.map((x) => ({ ...x, __group: o.label })) : [o as SelectOption])), [rawOptions]);
  const multi = mode === "multiple" || mode === "tags";
  const searchable = showSearch || multi || !!onSearch;
  const [own, setOwn] = useState<any>(defaultValue ?? (multi ? [] : undefined));
  const cur = "value" in props ? value : own;
  const selected: any[] = multi ? (Array.isArray(cur) ? cur : cur == null ? [] : [cur]) : [];
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const anchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Remember labels of chosen options, so chips keep their names when a remote search replaces the options.
  const known = useRef(new Map<any, SelectOption>());
  options.forEach((o) => known.current.set(o.value, o));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || filterOption === false || (onSearch && filterOption === undefined)) return options;
    return options.filter((o) => {
      if (typeof filterOption === "function") return filterOption(query, o);
      const field = optionFilterProp && optionFilterProp !== "children" ? o[optionFilterProp] : o.label;
      const text = (o.searchText ?? textOf(field as ReactNode)) || String(o.value ?? "");
      return text.toLowerCase().includes(q);
    });
  }, [options, query, filterOption, optionFilterProp, onSearch]);
  const tagCandidate = mode === "tags" && query.trim() && !options.some((o) => String(o.value) === query.trim()) ? query.trim() : null;
  const rows: SelectOption[] = tagCandidate ? [{ value: tagCandidate, label: tagCandidate }, ...filtered] : filtered;

  useEffect(() => { setActive(0); }, [query, open]);
  useEffect(() => { listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active]);

  const commit = (next: any, option?: any) => { setOwn(next); onChange?.(next, option); };
  const choose = (o: SelectOption) => {
    if (o.disabled) return;
    if (multi) {
      const has = selected.some((v) => Object.is(v, o.value));
      if (!has && maxCount !== undefined && selected.length >= maxCount) return;
      const next = has ? selected.filter((v) => !Object.is(v, o.value)) : [...selected, o.value];
      commit(next, next.map((v) => known.current.get(v) ?? { value: v, label: v }));
      setQuery(""); onSearch?.("");
      inputRef.current?.focus();
    } else {
      commit(o.value, o);
      setOpen(false); setQuery("");
      anchorRef.current?.focus();
    }
  };
  const clear = () => { commit(multi ? [] : undefined, undefined); setQuery(""); };

  const onKey = (e: KeyboardEvent) => {
    if (disabled) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { setOpen(true); return; }
      setActive((a) => { const n = rows.length; if (!n) return 0; return (a + (e.key === "ArrowDown" ? 1 : -1) + n) % n; });
    } else if (e.key === "Enter") {
      if (open && rows[active]) { e.preventDefault(); choose(rows[active]); } else if (!open) { e.preventDefault(); setOpen(true); }
    } else if (e.key === " " && !searchable) {
      e.preventDefault(); setOpen((o) => !o);
    } else if (e.key === "Escape") {
      if (open) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    } else if (e.key === "Backspace" && multi && !query && selected.length) {
      commit(selected.slice(0, -1));
    } else if (e.key === "Tab") setOpen(false);
  };

  const onType = (e: ChangeEvent<HTMLInputElement>) => {
    let t = e.target.value;
    if (mode === "tags" && tokenSeparators?.length) {
      const parts = t.split(new RegExp(`[${tokenSeparators.map((s) => s.replace(/[\\\]^-]/g, "\\$&")).join("")}]`));
      if (parts.length > 1) {
        const add = parts.slice(0, -1).map((p) => p.trim()).filter((p) => p && !selected.includes(p));
        if (add.length) commit([...selected, ...add].slice(0, maxCount ?? Infinity));
        t = parts[parts.length - 1];
      }
    }
    setQuery(t); onSearch?.(t);
    if (!open) setOpen(true);
  };

  const single = !multi && cur !== undefined && cur !== null ? (known.current.get(cur) ?? { value: cur, label: String(cur) }) : null;
  const hasValue = multi ? selected.length > 0 : single !== null;
  const invalid = status === "error" || aria["aria-invalid"];
  const activeId = open && rows[active] ? `${listId}-${active}` : undefined;

  return (
    <Popover.Root open={open && !disabled} onOpenChange={(o) => { setOpen(o); if (!o) { setQuery(""); onBlur?.(); } }}>
      <Popover.Anchor asChild>
        <div ref={anchorRef} id={searchable ? undefined : id} className={cx("ui-select", multi && "ui-select-multi", size !== "middle" && `ui-select-${size}`, open && "is-open", disabled && "is-disabled", invalid && "is-invalid", className)} style={style}
          aria-invalid={searchable ? undefined : invalid || undefined}
          aria-describedby={searchable ? undefined : aria["aria-describedby"]}
          aria-required={searchable ? undefined : aria["aria-required"]}
          role={searchable ? undefined : "combobox"} tabIndex={searchable || disabled ? undefined : 0} aria-expanded={searchable ? undefined : open} aria-controls={listId} aria-haspopup="listbox" aria-label={searchable ? undefined : aria["aria-label"]} aria-activedescendant={searchable ? undefined : activeId} aria-disabled={disabled || undefined}
          onKeyDown={searchable ? undefined : onKey}
          onMouseDown={(e) => { if (disabled) return; if ((e.target as HTMLElement).closest(".ui-select-chip-x, .ui-select-clear")) return; if (e.target !== inputRef.current) e.preventDefault(); setOpen(searchable ? true : !open); (searchable ? inputRef.current : anchorRef.current)?.focus(); }}>
          <div className="ui-select-value">
            {multi && selected.map((v) => {
              const o = known.current.get(v);
              return <span className="ui-select-chip" key={String(v)}>{o?.display ?? o?.label ?? String(v)}<button type="button" className="ui-select-chip-x" aria-label={`Remove ${textOf(o?.label ?? v)}`} onClick={() => commit(selected.filter((x) => !Object.is(x, v)))} disabled={disabled}><FiX /></button></span>;
            })}
            {searchable && (
              <input ref={inputRef} id={id} className="ui-select-search" value={query} onChange={onType} onKeyDown={onKey} disabled={disabled} autoComplete="off"
                aria-describedby={aria["aria-describedby"]} aria-required={aria["aria-required"]}
                role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={activeId} aria-label={aria["aria-label"]} aria-invalid={invalid || undefined}
                style={!multi && single && !query ? { position: "absolute", opacity: 0 } : undefined} size={Math.max(1, query.length + 1)} />
            )}
            {!multi && single && !query && <span className="ui-select-single">{single.display ?? single.label ?? String(single.value)}</span>}
            {!hasValue && !query && <span className="ui-select-placeholder">{placeholder}</span>}
          </div>
          <span className="ui-select-arrow" aria-hidden>{loading ? <FiLoader className="ui-spin-icon" /> : searchable && open ? <FiSearch /> : <FiChevronDown />}</span>
          {allowClear && hasValue && !disabled && <button type="button" className="ui-select-clear" aria-label="Clear" onClick={(e) => { e.stopPropagation(); clear(); }}><FiX /></button>}
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content className={cx("ui-pop", "ui-select-pop", popupMatchSelectWidth === true && "match-width")} style={typeof popupMatchSelectWidth === "number" ? { width: popupMatchSelectWidth } : undefined} align="start" sideOffset={4} collisionPadding={8}
          onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => { if (anchorRef.current?.contains(e.target as Node)) e.preventDefault(); }}>
          <div ref={listRef} id={listId} role="listbox" aria-multiselectable={multi || undefined} className="ui-select-list">
            {loading && !rows.length ? <div className="ui-select-empty"><FiLoader className="ui-spin-icon" /> Loading…</div>
              : !rows.length ? <div className="ui-select-empty">{notFoundContent ?? "No matches"}</div>
              : rows.map((o, i) => {
                const isSel = multi ? selected.some((v) => Object.is(v, o.value)) : single !== null && Object.is(single.value, o.value);
                const heading = o.__group !== undefined && (i === 0 || rows[i - 1].__group !== o.__group) ? <div className="ui-select-group" role="presentation">{o.__group}</div> : null;
                return (
                  <Fragment key={`${String(o.value)}-${i}`}>{heading}
                  <div id={`${listId}-${i}`} data-index={i} role="option" aria-selected={isSel} aria-disabled={o.disabled || undefined} title={o.title}
                    className={cx("ui-select-option", isSel && "is-selected", i === active && "is-active", o.disabled && "is-disabled")}
                    onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(o)}>
                    <span className="ui-select-option-label">{tagCandidate && i === 0 ? <>Add “{o.label}”</> : o.label ?? String(o.value)}</span>
                    {isSel && <FiCheck className="ui-select-tick" aria-hidden />}
                  </div></Fragment>
                );
              })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/* ================================================================ TreeSelect / Tree */

export interface TreeNode { title?: ReactNode; label?: ReactNode; value?: any; key?: any; children?: TreeNode[]; disabled?: boolean; selectable?: boolean }

export function TreeSelect({ treeData = [], treeNodeFilterProp: _f, treeDefaultExpandAll: _e, ...props }: Omit<SelectProps, "options"> & { treeData?: TreeNode[]; treeNodeFilterProp?: string; treeDefaultExpandAll?: boolean }) {
  const options = useMemo(() => {
    const out: SelectOption[] = [];
    const walk = (nodes: TreeNode[], depth: number, trail: string[]) => nodes.forEach((n) => {
      const title = n.title ?? n.label;
      const text = textOf(title);
      out.push({ value: n.value ?? n.key, disabled: n.disabled || n.selectable === false, searchText: [...trail, text].join(" › "), display: title, label: <span className="ui-tree-option" style={{ paddingLeft: depth * 16 }}>{depth > 0 && <span className="ui-tree-option-guide" aria-hidden>└</span>}{title}</span> });
      if (n.children?.length) walk(n.children, depth + 1, [...trail, text]);
    });
    walk(treeData, 0, []);
    return out;
  }, [treeData]);
  return <Select {...props} options={options} />;
}

export function Tree({ treeData = [], selectedKeys, onSelect, defaultExpandAll, blockNode, className }: { treeData?: TreeNode[]; selectedKeys?: any[]; onSelect?: (keys: any[], info: { node: TreeNode; selected: boolean }) => void; defaultExpandAll?: boolean; blockNode?: boolean; className?: string }) {
  const [open, setOpen] = useState<Set<any>>(() => {
    const s = new Set<any>();
    if (defaultExpandAll) { const walk = (ns: TreeNode[]) => ns.forEach((n) => { if (n.children?.length) { s.add(n.key); walk(n.children); } }); walk(treeData); }
    return s;
  });
  const render = (nodes: TreeNode[], depth: number): ReactNode => (
    <ul role={depth ? "group" : "tree"} className={cx(depth === 0 && "ui-tree", depth === 0 && className, blockNode && "is-block")}>
      {nodes.map((n) => {
        const isOpen = open.has(n.key);
        const sel = selectedKeys?.includes(n.key);
        return (
          <li key={String(n.key)} role="treeitem" aria-expanded={n.children?.length ? isOpen : undefined} aria-selected={!!sel}>
            <div className={cx("ui-tree-row", sel && "is-selected")} style={{ paddingLeft: depth * 14 }}>
              {n.children?.length ? <button type="button" className="ui-tree-toggle" aria-label={isOpen ? "Collapse" : "Expand"} onClick={() => setOpen((s) => { const x = new Set(s); if (x.has(n.key)) x.delete(n.key); else x.add(n.key); return x; })}><FiChevronRight className={cx(isOpen && "is-open")} /></button> : <span className="ui-tree-toggle" />}
              <button type="button" className="ui-tree-title" disabled={n.disabled} onClick={() => onSelect?.(sel ? [] : [n.key], { node: n, selected: !sel })}>{n.title ?? n.label}</button>
            </div>
            {n.children?.length && isOpen ? render(n.children, depth + 1) : null}
          </li>
        );
      })}
    </ul>
  );
  return <>{render(treeData, 0)}</>;
}

/* ================================================================ AutoComplete */

export function AutoComplete({ options = [], ...props }: InputProps & { options?: { value: string; label?: ReactNode }[] }) {
  const listId = useId();
  return <><Input {...props} list={listId} autoComplete="off" /><datalist id={listId}>{options.map((o) => <option key={o.value} value={o.value} />)}</datalist></>;
}

/* ================================================================ Pagination */

export interface PaginationProps { current?: number; defaultCurrent?: number; total?: number; pageSize?: number; onChange?: (page: number, pageSize: number) => void; showSizeChanger?: boolean; pageSizeOptions?: number[]; hideOnSinglePage?: boolean; size?: "small" | "default"; className?: string; simple?: boolean; showTotal?: (total: number, range: [number, number]) => ReactNode }

export function Pagination({ current, defaultCurrent = 1, total = 0, pageSize, onChange, showSizeChanger, pageSizeOptions = [10, 20, 50, 100], hideOnSinglePage, size, className, showTotal }: PaginationProps) {
  const [own, setOwn] = useState(defaultCurrent);
  const [ownSize, setOwnSize] = useState(10);
  const ps = pageSize ?? ownSize;
  const pages = Math.max(1, Math.ceil(total / ps));
  const page = Math.min(current ?? own, pages);
  if (hideOnSinglePage && pages <= 1) return null;
  if (total <= 0) return null;
  const go = (p: number) => { if (p < 1 || p > pages || p === page) return; setOwn(p); onChange?.(p, ps); };
  const items: (number | "gap")[] = [];
  const add = (p: number) => { if (!items.includes(p)) items.push(p); };
  add(1);
  if (page > 4) items.push("gap");
  for (let p = Math.max(2, page - 2); p <= Math.min(pages - 1, page + 2); p++) add(p);
  if (page < pages - 3) items.push("gap");
  if (pages > 1) add(pages);
  return (
    <nav className={cx("ui-pagination", size === "small" && "ui-pagination-small", className)} aria-label="Pagination">
      {showTotal && <span className="ui-pagination-total">{showTotal(total, [(page - 1) * ps + 1, Math.min(total, page * ps)])}</span>}
      <button type="button" className="ui-page" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Previous page"><FiChevronLeft /></button>
      {items.map((p, i) => p === "gap" ? <span key={`g${i}`} className="ui-page-gap" aria-hidden>…</span>
        : <button key={p} type="button" className={cx("ui-page", p === page && "is-active")} aria-current={p === page ? "page" : undefined} aria-label={`Page ${p}`} onClick={() => go(p)}>{p}</button>)}
      <button type="button" className="ui-page" onClick={() => go(page + 1)} disabled={page >= pages} aria-label="Next page"><FiChevronRight /></button>
      {showSizeChanger && (
        <select className="ui-page-size" value={ps} aria-label="Rows per page" onChange={(e) => { const n = Number(e.target.value); setOwnSize(n); setOwn(1); onChange?.(1, n); }}>
          {pageSizeOptions.map((n) => <option key={n} value={n}>{n} / page</option>)}
        </select>
      )}
    </nav>
  );
}

/* ================================================================ Upload */

export interface UploadFile { uid: string; name: string; status?: "uploading" | "done" | "error"; url?: string; thumbUrl?: string; response?: any; originFileObj?: File; size?: number; type?: string }
export interface UploadRequestOption { file: File; onSuccess?: (response?: any) => void; onError?: (err: Error) => void; onProgress?: (e: { percent: number }) => void }
export interface UploadProps {
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  maxCount?: number;
  listType?: "text" | "picture" | "picture-card";
  showUploadList?: boolean | { showPreviewIcon?: boolean; showRemoveIcon?: boolean };
  beforeUpload?: (file: File, list: File[]) => boolean | void | typeof LIST_IGNORE | Promise<boolean | void | File | typeof LIST_IGNORE>;
  customRequest?: (opt: UploadRequestOption) => void;
  onRemove?: (file: UploadFile) => boolean | void | Promise<boolean | void>;
  onChange?: (info: { file: UploadFile; fileList: UploadFile[] }) => void;
  fileList?: UploadFile[];
  className?: string;
  children?: ReactNode;
  id?: string;
}

const LIST_IGNORE = "LIST_IGNORE" as const;
let uidSeq = 0;
const newUid = () => `upload-${++uidSeq}`;
function UploadBase({ accept, multiple, disabled, maxCount, listType = "text", showUploadList = true, beforeUpload, customRequest, onRemove, onChange, fileList, className, children, id }: UploadProps) {
  const input = useRef<HTMLInputElement>(null);
  const [own, setOwn] = useState<UploadFile[]>([]);
  const list = fileList ?? own;
  const listRef = useRef(list);
  listRef.current = list;
  const update = (next: UploadFile[], file: UploadFile) => { listRef.current = next; setOwn(next); onChange?.({ file, fileList: next }); };
  useEffect(() => () => { own.forEach((f) => f.thumbUrl?.startsWith("blob:") && URL.revokeObjectURL(f.thumbUrl)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handle = async (files: File[]) => {
    for (const file of files) {
      if (maxCount !== undefined && listRef.current.length >= maxCount && maxCount !== 1) break;
      const ok = beforeUpload ? await beforeUpload(file, files) : true;
      if (ok === false || ok === LIST_IGNORE) continue;
      const entry: UploadFile = { uid: newUid(), name: file.name, status: "uploading", originFileObj: file, size: file.size, type: file.type, thumbUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined };
      const base = maxCount === 1 ? [] : listRef.current;
      update([...base, entry], entry);
      const patch = (p: Partial<UploadFile>) => { const next = listRef.current.map((f) => (f.uid === entry.uid ? { ...f, ...p } : f)); update(next, { ...entry, ...p }); };
      if (customRequest) customRequest({ file, onSuccess: (response) => patch({ status: "done", response }), onError: () => patch({ status: "error" }) });
      else patch({ status: "done" });
    }
  };
  const remove = async (f: UploadFile) => {
    const ok = onRemove ? await onRemove(f) : true;
    if (ok === false) return;
    if (f.thumbUrl?.startsWith("blob:")) URL.revokeObjectURL(f.thumbUrl);
    update(listRef.current.filter((x) => x.uid !== f.uid), f);
  };
  const pick = () => { if (!disabled) input.current?.click(); };
  const showList = showUploadList !== false;
  const trigger = (children !== undefined && children !== null && children !== false) && (
    <div className={cx("ui-upload-trigger", listType === "picture-card" && "ui-upload-card")} role="button" tabIndex={disabled ? -1 : 0} aria-disabled={disabled || undefined}
      onClick={(e) => { e.preventDefault(); pick(); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }}>
      {children}
    </div>
  );
  return (
    <div className={cx("ui-upload", listType === "picture-card" && "ui-upload-cards", className)}>
      <input ref={input} id={id} type="file" hidden accept={accept} multiple={multiple} disabled={disabled}
        onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; void handle(files); }} />
      {showList && listType === "picture-card" && list.map((f) => (
        <div key={f.uid} className={cx("ui-upload-card", "ui-upload-item", f.status === "error" && "is-error")}>
          {f.thumbUrl || f.url ? <img src={f.thumbUrl ?? f.url} alt={f.name} /> : <span>{f.name}</span>}
          {f.status === "uploading" && <span className="ui-upload-busy"><FiLoader className="ui-spin-icon" /></span>}
          <button type="button" className="ui-upload-remove" aria-label={`Remove ${f.name}`} onClick={() => void remove(f)}><FiX /></button>
        </div>
      ))}
      {trigger}
      {showList && listType !== "picture-card" && list.length > 0 && (
        <ul className="ui-upload-list">{list.map((f) => <li key={f.uid} className={cx(f.status === "error" && "is-error")}><span>{f.name}</span>{f.status === "uploading" && <FiLoader className="ui-spin-icon" />}<button type="button" aria-label={`Remove ${f.name}`} onClick={() => void remove(f)}><FiX /></button></li>)}</ul>
      )}
    </div>
  );
}

type UploadType = typeof UploadBase & { LIST_IGNORE: typeof LIST_IGNORE };
export const Upload = UploadBase as UploadType;
Upload.LIST_IGNORE = LIST_IGNORE;

/* ================================================================ ColorPicker */

export interface Color { toHexString: () => string }
export function ColorPicker({ value, onChange, onChangeComplete, presets, showText, disabled }: { value?: string; onChange?: (c: Color, hex: string) => void; onChangeComplete?: (c: Color) => void; presets?: { label: ReactNode; colors: string[] }[]; showText?: boolean; disabled?: boolean }) {
  const hex = (value ?? "#000000").slice(0, 7);
  const wrap = (h: string): Color => ({ toHexString: () => h });
  const set = (h: string) => { onChange?.(wrap(h), h); onChangeComplete?.(wrap(h)); };
  return (
    <span className="ui-color">
      <label className="ui-color-swatch" style={{ background: hex }}>
        <input type="color" value={hex} disabled={disabled} onChange={(e) => onChange?.(wrap(e.target.value), e.target.value)} onBlur={(e) => onChangeComplete?.(wrap(e.target.value))} aria-label="Pick a colour" />
      </label>
      {showText && <span className="ui-color-text mono">{hex.toUpperCase()}</span>}
      {presets?.flatMap((p) => p.colors).map((c) => <button key={c} type="button" className={cx("ui-color-preset", c.toLowerCase() === hex.toLowerCase() && "is-active")} style={{ background: c }} aria-label={`Use ${c}`} onClick={() => set(c)} disabled={disabled} />)}
    </span>
  );
}

/* ================================================================ Rate */

export function Rate({ value = 0, count = 5, allowHalf, disabled, onChange, className, style }: { value?: number; count?: number; allowHalf?: boolean; disabled?: boolean; onChange?: (v: number) => void; className?: string; style?: CSSProperties; id?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value;
  const star = (i: number) => {
    const fill = Math.max(0, Math.min(1, shown - i));
    const pct = allowHalf || disabled ? (fill >= 0.75 ? 100 : fill >= 0.25 ? 50 : 0) : fill >= 0.5 ? 100 : 0;
    return <span className="ui-rate-star" aria-hidden><FiStar className="ui-rate-bg" /><span className="ui-rate-fill" style={{ width: `${pct}%` }}><FiStar /></span></span>;
  };
  if (disabled || !onChange) return <span className={cx("ui-rate", className)} style={style} role="img" aria-label={`${Number(value).toFixed(1)} out of ${count} stars`}>{Array.from({ length: count }, (_, i) => <span key={i}>{star(i)}</span>)}</span>;
  return (
    <span className={cx("ui-rate", "is-interactive", className)} style={style} role="radiogroup" onMouseLeave={() => setHover(null)}>
      {Array.from({ length: count }, (_, i) => <button key={i} type="button" role="radio" aria-checked={Math.ceil(value) === i + 1} aria-label={`${i + 1} star${i ? "s" : ""}`} onMouseEnter={() => setHover(i + 1)} onClick={() => onChange(i + 1)}>{star(i)}</button>)}
    </span>
  );
}

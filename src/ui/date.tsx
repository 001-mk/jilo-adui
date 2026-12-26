"use client";
/* Date pickers on top of the browser's native inputs (fast, accessible, mobile-friendly) that keep antd's dayjs values. */
import { useState, type CSSProperties, type ReactNode } from "react";
import dayjs, { type Dayjs } from "dayjs";
import { Popover } from "radix-ui";
import { FiCalendar, FiX } from "react-icons/fi";
import { cx } from "./util";

type Picker = "date" | "month" | "week" | "year";
const FMT = { date: "YYYY-MM-DD", datetime: "YYYY-MM-DDTHH:mm", month: "YYYY-MM" } as const;
const kind = (picker: Picker | undefined, showTime: boolean | undefined) => (picker === "month" ? "month" : showTime ? "datetime-local" : "date");
const fmtFor = (k: string) => (k === "month" ? FMT.month : k === "datetime-local" ? FMT.datetime : FMT.date);

/** Turn antd's disabledDate into native min/max by probing outward from today (all callers disable one or both ends). */
function bounds(disabledDate: ((d: Dayjs) => boolean) | undefined, unit: "day" | "month") {
  if (!disabledDate) return {};
  const today = dayjs().startOf(unit);
  const out: { min?: Dayjs; max?: Dayjs } = {};
  const span = unit === "day" ? 3660 : 240;
  if (disabledDate(today.subtract(1, unit))) {
    let d = today; for (let i = 0; i < span && disabledDate(d); i++) d = d.add(1, unit);
    out.min = d;
  }
  let hi = out.min ?? today;
  if (!disabledDate(hi)) {
    let i = 0;
    while (i < span && !disabledDate(hi.add(1, unit))) { hi = hi.add(1, unit); i++; }
    if (i < span) out.max = hi;
  }
  return out;
}

export interface DatePickerProps { value?: Dayjs | null; defaultValue?: Dayjs | null; onChange?: (d: Dayjs | null, s: string) => void; picker?: Picker; showTime?: boolean | object; disabledDate?: (d: Dayjs) => boolean; allowClear?: boolean; placeholder?: string; disabled?: boolean; style?: CSSProperties; className?: string; format?: string; id?: string; size?: "small" | "middle" | "large"; "aria-label"?: string; "aria-invalid"?: boolean; "aria-describedby"?: string; "aria-required"?: boolean }

function DatePickerBase(props: DatePickerProps) {
  const { value, defaultValue, onChange, picker, showTime, disabledDate, allowClear = true, placeholder, disabled, style, className, id, size, ...aria } = props;
  const [own, setOwn] = useState<Dayjs | null>(defaultValue ?? null);
  const cur = "value" in props ? value : own;
  const k = kind(picker, !!showTime);
  const f = fmtFor(k);
  const b = bounds(disabledDate, picker === "month" ? "month" : "day");
  const set = (d: Dayjs | null) => { setOwn(d); onChange?.(d, d ? d.format(f) : ""); };
  return (
    <span className={cx("ui-input", "ui-date", size && size !== "middle" && `ui-input-${size}`, aria["aria-invalid"] && "is-invalid", disabled && "is-disabled", className)} style={style}>
      <input type={k} id={id} value={cur && cur.isValid() ? cur.format(f) : ""} min={b.min?.format(f)} max={b.max?.format(f)} disabled={disabled} placeholder={placeholder} aria-label={aria["aria-label"] ?? placeholder} aria-invalid={aria["aria-invalid"]} aria-describedby={aria["aria-describedby"]} aria-required={aria["aria-required"]}
        onChange={(e) => { const v = e.target.value; if (!v) { set(null); return; } const d = dayjs(v); if (d.isValid() && !disabledDate?.(d)) set(d); }} />
      {allowClear && cur && !disabled ? <button type="button" className="ui-input-clear" aria-label="Clear date" onClick={() => set(null)}><FiX /></button> : <span className="ui-input-affix" aria-hidden><FiCalendar /></span>}
    </span>
  );
}

type Range = [Dayjs | null, Dayjs | null] | null;
export interface RangePickerProps { value?: Range; defaultValue?: Range; onChange?: (r: Range, s: [string, string]) => void; showTime?: boolean | object; allowEmpty?: [boolean, boolean]; allowClear?: boolean; presets?: { label: ReactNode; value: [Dayjs, Dayjs] | (() => [Dayjs, Dayjs]) }[]; disabledDate?: (d: Dayjs) => boolean; style?: CSSProperties; className?: string; format?: string; suffixIcon?: ReactNode; disabled?: boolean; picker?: Picker; placeholder?: [string, string]; id?: string; "aria-invalid"?: boolean; "aria-describedby"?: string; "aria-required"?: boolean }

function RangePicker(props: RangePickerProps) {
  const { value, defaultValue, onChange, showTime, allowEmpty, allowClear = true, presets, disabledDate, style, className, disabled, picker, placeholder, id } = props;
  const inputAria = {
    "aria-invalid": props["aria-invalid"],
    "aria-describedby": props["aria-describedby"],
    "aria-required": props["aria-required"],
  };
  const [own, setOwn] = useState<Range>(defaultValue ?? null);
  // A controlled range still needs a local draft until both endpoints are filled.
  const [draft, setDraft] = useState<{ base: Range | undefined; range: Range } | null>(null);
  if (draft && draft.base !== value) setDraft(null);
  const cur = draft && draft.base === value ? draft.range : "value" in props ? value : own;
  const k = kind(picker, !!showTime);
  const f = fmtFor(k);
  const b = bounds(disabledDate, picker === "month" ? "month" : "day");
  const [start, end] = cur ?? [null, null];
  const set = (r: Range) => { setDraft(null); setOwn(r); onChange?.(r, [r?.[0]?.format(f) ?? "", r?.[1]?.format(f) ?? ""]); };
  const edit = (i: 0 | 1, v: string) => {
    const d = v ? dayjs(v) : null;
    if (d && (!d.isValid() || disabledDate?.(d))) return;
    const next: [Dayjs | null, Dayjs | null] = [start, end];
    next[i] = d && !showTime ? (i === 0 ? d.startOf("day") : d.endOf("day")) : d;
    if (next[0] && next[1] && next[0].isAfter(next[1])) next.reverse();
    const empty = (j: 0 | 1) => !next[j] && !allowEmpty?.[j];
    if (empty(0) || empty(1)) {
      if (!next[0] && !next[1]) set(null);
      else setDraft({ base: value, range: next });
      return;
    }
    set(next);
  };
  const [open, setOpen] = useState(false);
  return (
    <span className={cx("ui-input", "ui-range", disabled && "is-disabled", className)} style={style}>
      <input {...inputAria} type={k} id={id} aria-label={placeholder?.[0] ?? "Start date"} value={start?.isValid() ? start.format(f) : ""} min={b.min?.format(f)} max={(end ?? b.max)?.format(f)} disabled={disabled} onChange={(e) => edit(0, e.target.value)} />
      <span className="ui-range-sep" aria-hidden>→</span>
      <input {...inputAria} type={k} aria-label={placeholder?.[1] ?? "End date"} value={end?.isValid() ? end.format(f) : ""} min={(start ?? b.min)?.format(f)} max={b.max?.format(f)} disabled={disabled} onChange={(e) => edit(1, e.target.value)} />
      {presets?.length ? (
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger asChild><button type="button" className="ui-range-presets" aria-label="Quick ranges" disabled={disabled}><FiCalendar /></button></Popover.Trigger>
          <Popover.Portal>
            <Popover.Content className="ui-pop ui-menu" align="end" sideOffset={6}>
              {presets.map((p, i) => <button key={i} type="button" className="ui-menu-item" onClick={() => { const v = typeof p.value === "function" ? p.value() : p.value; set([v[0], v[1]]); setOpen(false); }}>{p.label}</button>)}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      ) : allowClear && (start || end) && !disabled ? <button type="button" className="ui-input-clear" aria-label="Clear dates" onClick={() => set(null)}><FiX /></button> : null}
    </span>
  );
}

type DatePickerType = typeof DatePickerBase & { RangePicker: typeof RangePicker };
export const DatePicker = DatePickerBase as DatePickerType;
DatePicker.RangePicker = RangePicker;

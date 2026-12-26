"use client";
import { Children, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type MouseEventHandler, type ReactNode } from "react";
import { FiAlertCircle, FiAlertTriangle, FiCheck, FiCheckCircle, FiChevronDown, FiCopy, FiInbox, FiInfo, FiLoader, FiLock, FiSearch, FiX, FiXCircle } from "react-icons/fi";
import { cx, toneStyle, type Size } from "./util";

/* ================================================================ Space */

const GAP: Record<string, number> = { small: 8, middle: 12, large: 20 };
const gapOf = (s?: Size | number) => (typeof s === "number" ? s : GAP[s ?? "small"]);
export interface SpaceProps { orientation?: "horizontal" | "vertical"; direction?: "horizontal" | "vertical"; size?: Size | number | [Size | number, Size | number]; wrap?: boolean; align?: "start" | "end" | "center" | "baseline"; style?: CSSProperties; className?: string; styles?: { item?: CSSProperties }; onClick?: MouseEventHandler<HTMLDivElement>; children?: ReactNode; split?: ReactNode }
function SpaceBase({ orientation, direction, size = "small", wrap, align, style, className, onClick, children, split }: SpaceProps) {
  const vertical = (orientation ?? direction) === "vertical";
  const [h, v] = Array.isArray(size) ? size : [size, size];
  const kids = Children.toArray(children).filter((c) => c !== "");
  return (
    <div className={cx("ui-space", vertical && "ui-space-vertical", className)} onClick={onClick}
      style={{ columnGap: gapOf(h), rowGap: gapOf(v), flexWrap: wrap ? "wrap" : undefined, alignItems: align === "start" ? "flex-start" : align === "end" ? "flex-end" : align ?? (vertical ? undefined : "center"), ...style }}>
      {split ? kids.map((k, i) => <span key={i} className="ui-space-split-item">{i > 0 && <span className="ui-space-split">{split}</span>}{k}</span>) : kids}
    </div>
  );
}
function Compact({ style, className, children, block }: { style?: CSSProperties; className?: string; children?: ReactNode; block?: boolean }) {
  return <div className={cx("ui-compact", block && "ui-compact-block", className)} style={style}>{children}</div>;
}
type SpaceType = typeof SpaceBase & { Compact: typeof Compact };
export const Space = SpaceBase as SpaceType;
Space.Compact = Compact;

export function Divider({ children, className, style, orientation, type }: { children?: ReactNode; className?: string; style?: CSSProperties; orientation?: "left" | "right" | "center"; type?: "horizontal" | "vertical" }) {
  if (type === "vertical") return <span className={cx("ui-divider-v", className)} style={style} role="separator" />;
  return <div className={cx("ui-divider", children !== undefined && "has-text", orientation && `is-${orientation}`, className)} style={style} role="separator">{children !== undefined && <span>{children}</span>}</div>;
}

/* ================================================================ Tag */

export function Tag({ color, icon, closable, onClose, onClick, className, style, children, bordered = true }: { color?: string; icon?: ReactNode; closable?: boolean; onClose?: (e: ReactMouseEvent) => void; onClick?: MouseEventHandler<HTMLSpanElement>; className?: string; style?: CSSProperties; children?: ReactNode; bordered?: boolean }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <span className={cx("ui-tag", !bordered && "is-borderless", onClick && "is-clickable", className)} style={{ ...toneStyle(color ?? "default"), ...style }} onClick={onClick}>
      {icon && <span className="ui-tag-icon">{icon}</span>}{children}
      {closable && <button type="button" className="ui-tag-close" aria-label="Remove" onClick={(e) => { e.stopPropagation(); onClose?.(e); if (!e.defaultPrevented) setHidden(true); }}><FiX /></button>}
    </span>
  );
}

/* ================================================================ Alert */

const ALERT_ICON = { success: <FiCheckCircle />, info: <FiInfo />, warning: <FiAlertTriangle />, error: <FiXCircle /> };
export interface AlertProps { type?: "success" | "info" | "warning" | "error"; message?: ReactNode; title?: ReactNode; description?: ReactNode; showIcon?: boolean; icon?: ReactNode; action?: ReactNode; closable?: boolean; onClose?: () => void; banner?: boolean; className?: string; style?: CSSProperties }
export function Alert({ type = "info", message, title, description, showIcon, icon, action, closable, onClose, banner, className, style }: AlertProps) {
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  const head = title ?? message;
  return (
    <div className={cx("ui-alert", `is-${type}`, description !== undefined && "has-description", banner && "is-banner", className)} style={style} role={type === "error" || type === "warning" ? "alert" : "status"}>
      {(showIcon ?? banner) && <span className="ui-alert-icon" aria-hidden>{icon ?? ALERT_ICON[type]}</span>}
      <div className="ui-alert-body">
        {head !== undefined && <div className="ui-alert-message">{head}</div>}
        {description !== undefined && <div className="ui-alert-description">{description}</div>}
      </div>
      {action && <div className="ui-alert-action">{action}</div>}
      {closable && <button type="button" className="ui-alert-close" aria-label="Close" onClick={() => { setClosed(true); onClose?.(); }}><FiX /></button>}
    </div>
  );
}

/* ================================================================ Empty / Result */

const SIMPLE = Symbol("simple");
function EmptyBase({ description = "Nothing here yet", image, children, className, style }: { description?: ReactNode; image?: ReactNode | typeof SIMPLE; children?: ReactNode; className?: string; style?: CSSProperties }) {
  const simple = image === SIMPLE;
  return (
    <div className={cx("ui-empty", simple && "is-simple", className)} style={style}>
      {image && !simple ? image : <span className="ui-empty-art" aria-hidden><FiInbox /></span>}
      {description !== false && <div className="ui-empty-text">{description}</div>}
      {children && <div className="ui-empty-extra">{children}</div>}
    </div>
  );
}
type EmptyType = typeof EmptyBase & { PRESENTED_IMAGE_SIMPLE: typeof SIMPLE; PRESENTED_IMAGE_DEFAULT: undefined };
export const Empty = EmptyBase as EmptyType;
Empty.PRESENTED_IMAGE_SIMPLE = SIMPLE;
Empty.PRESENTED_IMAGE_DEFAULT = undefined;

const RESULT_ICON: Record<string, ReactNode> = { success: <FiCheckCircle />, error: <FiXCircle />, info: <FiInfo />, warning: <FiAlertTriangle />, "404": <FiSearch />, "403": <FiLock />, "500": <FiAlertCircle /> };
export function Result({ status = "info", title, subTitle, extra, icon, children, className, style }: { status?: "success" | "error" | "info" | "warning" | "404" | "403" | "500" | 404 | 403 | 500; title?: ReactNode; subTitle?: ReactNode; extra?: ReactNode; icon?: ReactNode; children?: ReactNode; className?: string; style?: CSSProperties }) {
  const s = String(status);
  const code = /^\d+$/.test(s);
  return (
    <div className={cx("ui-result", `is-${code ? (s === "403" ? "warning" : s === "404" ? "info" : "error") : s}`, className)} style={style}>
      <div className="ui-result-icon" aria-hidden>{icon ?? (code ? <span className="ui-result-code">{s}</span> : RESULT_ICON[s])}</div>
      {title && <h2 className="ui-result-title">{title}</h2>}
      {subTitle && <p className="ui-result-sub">{subTitle}</p>}
      {extra && <div className="ui-result-extra">{extra}</div>}
      {children}
    </div>
  );
}

/* ================================================================ Skeleton / Spin */

function SkeletonBase({ active = true, paragraph, title = true, avatar, loading, children, className, style }: { active?: boolean; paragraph?: boolean | { rows?: number; width?: number | string | (number | string)[] }; title?: boolean; avatar?: boolean; loading?: boolean; children?: ReactNode; className?: string; style?: CSSProperties }) {
  if (loading === false) return <>{children}</>;
  const rows = paragraph === false ? 0 : typeof paragraph === "object" && paragraph.rows !== undefined ? paragraph.rows : 3;
  return (
    <div className={cx("ui-skeleton", active && "is-active", className)} style={style} aria-busy="true" aria-label="Loading">
      {avatar && <span className="ui-skeleton-avatar" />}
      <div className="ui-skeleton-lines">
        {title && <span className="ui-skeleton-title" />}
        {Array.from({ length: rows }, (_, i) => <span key={i} className="ui-skeleton-line" style={{ width: i === rows - 1 && rows > 1 ? "62%" : undefined }} />)}
      </div>
    </div>
  );
}
const SkelBlock = ({ active = true, style, className, children }: { active?: boolean; style?: CSSProperties; className?: string; children?: ReactNode }) => <span className={cx("ui-skeleton-block", active && "is-active", className)} style={style}>{children}</span>;
type SkeletonType = typeof SkeletonBase & { Node: typeof SkelBlock; Image: typeof SkelBlock; Input: typeof SkelBlock; Button: typeof SkelBlock; Avatar: typeof SkelBlock };
export const Skeleton = SkeletonBase as SkeletonType;
Skeleton.Node = SkelBlock; Skeleton.Image = SkelBlock; Skeleton.Input = SkelBlock; Skeleton.Button = SkelBlock; Skeleton.Avatar = SkelBlock;

export function Spin({ size = "default", spinning = true, tip, children, className, fullscreen }: { size?: "small" | "default" | "large"; spinning?: boolean; tip?: ReactNode; children?: ReactNode; className?: string; fullscreen?: boolean }) {
  const icon = <span className={cx("ui-spin", `ui-spin-${size}`, fullscreen && "is-fullscreen", className)} role="status" aria-label="Loading"><FiLoader className="ui-spin-icon" />{tip && <span className="ui-spin-tip">{tip}</span>}</span>;
  if (children === undefined) return spinning ? icon : null;
  return <div className={cx("ui-spin-wrap", spinning && "is-spinning")}>{spinning && <div className="ui-spin-cover">{icon}</div>}<div className="ui-spin-content">{children}</div></div>;
}

/* ================================================================ Avatar / Badge */

export function Avatar({ src, icon, shape = "circle", size = "default", alt = "", children, className, style }: { src?: string | null; icon?: ReactNode; shape?: "circle" | "square"; size?: number | "small" | "default" | "large"; alt?: string; children?: ReactNode; className?: string; style?: CSSProperties }) {
  const [broken, setBroken] = useState(false);
  const px = typeof size === "number" ? size : size === "small" ? 24 : size === "large" ? 40 : 32;
  return (
    <span className={cx("ui-avatar", shape === "square" && "is-square", className)} style={{ width: px, height: px, fontSize: Math.max(11, px * 0.42), ...style }}>
      {src && !broken ? <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setBroken(true)} /> : icon ?? children}
    </span>
  );
}

export function Badge({ count, overflowCount = 99, dot, size, showZero, children, className, color }: { count?: number | ReactNode; overflowCount?: number; dot?: boolean; size?: "small" | "default"; showZero?: boolean; children?: ReactNode; className?: string; color?: string }) {
  const n = typeof count === "number" ? count : undefined;
  const show = dot || (n !== undefined ? n > 0 || showZero : count !== undefined && count !== null);
  const label = n !== undefined ? (n > overflowCount ? `${overflowCount}+` : String(n)) : count;
  return (
    <span className={cx("ui-badge-wrap", className)}>
      {children}
      {show && <sup className={cx("ui-badge", dot && "is-dot", size === "small" && "is-small", children === undefined && "is-standalone")} style={color ? { background: color } : undefined}>{!dot && label}</sup>}
    </span>
  );
}

/* ================================================================ Card */

function CardBase({ title, extra, cover, actions, size, className, style, children, onClick, hoverable }: { title?: ReactNode; extra?: ReactNode; cover?: ReactNode; actions?: ReactNode[]; size?: "small" | "default"; className?: string; style?: CSSProperties; children?: ReactNode; onClick?: MouseEventHandler<HTMLDivElement>; hoverable?: boolean }) {
  return (
    <div className={cx("ui-card", size === "small" && "ui-card-small", hoverable && "is-hoverable", className)} style={style} onClick={onClick}>
      {cover && <div className="ui-card-cover">{cover}</div>}
      {(title || extra) && <div className="ui-card-head"><div className="ui-card-title">{title}</div>{extra && <div className="ui-card-extra">{extra}</div>}</div>}
      {children !== undefined && <div className="ui-card-body">{children}</div>}
      {actions?.length ? <div className="ui-card-actions">{actions.map((a, i) => <div key={i}>{a}</div>)}</div> : null}
    </div>
  );
}
const CardMeta = ({ title, description, avatar }: { title?: ReactNode; description?: ReactNode; avatar?: ReactNode }) => <div className="ui-card-meta">{avatar}<div><div className="ui-card-meta-title">{title}</div>{description && <div className="ui-card-meta-desc">{description}</div>}</div></div>;
type CardType = typeof CardBase & { Meta: typeof CardMeta };
export const Card = CardBase as CardType;
Card.Meta = CardMeta;

/* ================================================================ Progress */

export function Progress({ percent = 0, size, showInfo = true, strokeColor, status, format, type = "line", className }: { percent?: number; size?: "small" | "default" | number | [number, number]; showInfo?: boolean; strokeColor?: string; status?: "success" | "exception" | "active" | "normal"; format?: (p?: number) => ReactNode; type?: "line" | "circle" | "dashboard"; className?: string }) {
  const p = Math.max(0, Math.min(100, percent));
  const done = status === "success" || (p >= 100 && status !== "exception");
  const color = strokeColor ?? (status === "exception" ? "var(--ui-danger)" : done ? "var(--ui-success)" : "var(--ui-accent)");
  const info = format ? format(p) : status === "exception" ? <FiX /> : done ? <FiCheck /> : `${Math.round(p)}%`;
  if (type !== "line") {
    const d = typeof size === "number" ? size : size === "small" ? 60 : 110;
    const r = 42, c = 2 * Math.PI * r;
    return (
      <span className={cx("ui-progress-circle", className)} style={{ width: d, height: d }} role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
        <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r={r} className="ui-progress-track" /><circle cx="50" cy="50" r={r} stroke={color} strokeDasharray={`${(p / 100) * c} ${c}`} className="ui-progress-arc" /></svg>
        {showInfo && <span className="ui-progress-info">{info}</span>}
      </span>
    );
  }
  const h = Array.isArray(size) ? size[1] : size === "small" ? 6 : 8;
  return (
    <div className={cx("ui-progress", className)} role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
      <div className="ui-progress-track-line" style={{ height: h }}><div className={cx("ui-progress-bar", status === "active" && "is-active")} style={{ width: `${p}%`, background: color }} /></div>
      {showInfo && <span className="ui-progress-info">{info}</span>}
    </div>
  );
}

/* ================================================================ Steps / Timeline */

export function Steps({ items = [], current = 0, status = "process", size, className, labelPlacement, direction, responsive: _r }: { items?: { title?: ReactNode; description?: ReactNode; status?: "wait" | "process" | "finish" | "error"; icon?: ReactNode }[]; current?: number; status?: "wait" | "process" | "finish" | "error"; size?: "small" | "default"; className?: string; labelPlacement?: "horizontal" | "vertical"; direction?: "horizontal" | "vertical"; responsive?: boolean }) {
  return (
    <ol className={cx("ui-steps", size === "small" && "ui-steps-small", labelPlacement === "vertical" && "is-label-vertical", direction === "vertical" && "is-vertical", className)}>
      {items.map((it, i) => {
        const st = it.status ?? (current < 0 ? "wait" : i < current ? "finish" : i === current ? status : "wait");
        return (
          <li key={i} className={cx("ui-step", `is-${st}`)} aria-current={i === current ? "step" : undefined}>
            <span className="ui-step-dot">{it.icon ?? (st === "finish" ? <FiCheck /> : st === "error" ? <FiX /> : i + 1)}</span>
            <span className="ui-step-text"><span className="ui-step-title">{it.title}</span>{it.description && <span className="ui-step-desc">{it.description}</span>}</span>
          </li>
        );
      })}
    </ol>
  );
}

const DOT_COLOR: Record<string, string> = { blue: "var(--ui-info)", green: "var(--ui-success)", red: "var(--ui-danger)", gray: "#98a2b3", grey: "#98a2b3", orange: "var(--ui-warning)" };
export function Timeline({ items = [], className }: { items?: { color?: string; children?: ReactNode; content?: ReactNode; label?: ReactNode; dot?: ReactNode; key?: string | number }[]; className?: string; mode?: string }) {
  return (
    <ol className={cx("ui-timeline", className)}>
      {items.map((it, i) => (
        <li key={it.key ?? i} className="ui-timeline-item">
          <span className="ui-timeline-dot" style={{ borderColor: it.color ? DOT_COLOR[it.color] ?? it.color : undefined }}>{it.dot}</span>
          <div className="ui-timeline-content">{it.label && <div className="ui-timeline-label">{it.label}</div>}{it.content ?? it.children}</div>
        </li>
      ))}
    </ol>
  );
}

/* ================================================================ Descriptions */

export interface DescriptionsItem { key?: string | number; label?: ReactNode; children?: ReactNode; span?: number | "filled" }
export function Descriptions({ items = [], column = 3, size, bordered, title, extra, style, className, layout }: { items?: DescriptionsItem[]; column?: number | Partial<Record<"xs" | "sm" | "md" | "lg" | "xl" | "xxl", number>>; size?: "small" | "middle" | "default"; bordered?: boolean; title?: ReactNode; extra?: ReactNode; style?: CSSProperties; className?: string; layout?: "horizontal" | "vertical" }) {
  const cols = typeof column === "number" ? column : column.lg ?? column.md ?? 2;
  return (
    <section className={cx("ui-desc", bordered && "is-bordered", size === "small" && "is-small", layout === "vertical" && "is-vertical", className)} style={style}>
      {(title || extra) && <header className="ui-desc-head"><h4>{title}</h4>{extra}</header>}
      <dl className="ui-desc-grid" style={{ "--desc-cols": cols } as CSSProperties}>
        {items.map((it, i) => (
          <div key={it.key ?? i} className="ui-desc-item" style={{ gridColumn: it.span === "filled" ? "1 / -1" : it.span && it.span > 1 ? `span ${Math.min(it.span, cols)}` : undefined }}>
            <dt>{it.label}</dt><dd>{it.children ?? "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/* ================================================================ List */

function ListBase<T>({ dataSource = [], renderItem, locale, loading, pagination, size, style, className, header, footer, rowKey }: { dataSource?: readonly T[]; renderItem: (item: T, index: number) => ReactNode; locale?: { emptyText?: ReactNode }; loading?: boolean; pagination?: false | { pageSize?: number; current?: number; onChange?: (p: number) => void; total?: number; showSizeChanger?: boolean; hideOnSinglePage?: boolean; size?: string }; size?: Size; style?: CSSProperties; className?: string; header?: ReactNode; footer?: ReactNode; rowKey?: keyof T | ((item: T) => string | number) }) {
  const [page, setPage] = useState(1);
  const ps = pagination ? pagination.pageSize ?? 10 : Infinity;
  const cur = pagination ? pagination.current ?? page : 1;
  const local = pagination && pagination.total === undefined;
  const shown = local ? dataSource.slice((cur - 1) * ps, cur * ps) : dataSource;
  const pages = pagination ? Math.ceil((pagination.total ?? dataSource.length) / ps) : 1;
  return (
    <div className={cx("ui-list", size === "small" && "ui-list-small", loading && "is-loading", className)} style={style} aria-busy={loading || undefined}>
      {header && <div className="ui-list-header">{header}</div>}
      {loading && !dataSource.length ? <div className="ui-list-loading"><FiLoader className="ui-spin-icon" /></div>
        : !dataSource.length ? (locale?.emptyText ?? <Empty />)
        : <ul>{shown.map((it, i) => <li key={rowKey ? String(typeof rowKey === "function" ? rowKey(it) : it[rowKey]) : i}>{renderItem(it, i)}</li>)}</ul>}
      {pagination && pages > 1 && (
        <div className="ui-list-pager">
          {Array.from({ length: pages }, (_, i) => <button key={i} type="button" className={cx("ui-page", cur === i + 1 && "is-active")} aria-current={cur === i + 1 ? "page" : undefined} onClick={() => { setPage(i + 1); pagination.onChange?.(i + 1); }}>{i + 1}</button>)}
        </div>
      )}
      {footer && <div className="ui-list-footer">{footer}</div>}
    </div>
  );
}
function ListItem({ actions, extra, children, onClick, style, className }: { actions?: ReactNode[]; extra?: ReactNode; children?: ReactNode; onClick?: MouseEventHandler<HTMLDivElement>; style?: CSSProperties; className?: string }) {
  return (
    <div className={cx("ui-list-item", onClick && "is-clickable", className)} style={style} onClick={onClick}
      {...(onClick ? { role: "button", tabIndex: 0, onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => { if (e.key === "Enter" && e.target === e.currentTarget) onClick(e as never); } } : {})}>
      <div className="ui-list-item-main">{children}</div>
      {extra}
      {actions?.length ? <div className="ui-list-item-actions" onClick={(e) => e.stopPropagation()}>{actions.map((a, i) => <span key={i}>{a}</span>)}</div> : null}
    </div>
  );
}
const ListItemMeta = ({ title, description, avatar }: { title?: ReactNode; description?: ReactNode; avatar?: ReactNode }) => <div className="ui-list-meta">{avatar && <div className="ui-list-meta-avatar">{avatar}</div>}<div><div className="ui-list-meta-title">{title}</div>{description && <div className="ui-list-meta-desc">{description}</div>}</div></div>;
type ListItemType = typeof ListItem & { Meta: typeof ListItemMeta };
const Item = ListItem as ListItemType;
Item.Meta = ListItemMeta;
type ListType = typeof ListBase & { Item: ListItemType };
export const List = ListBase as ListType;
List.Item = Item;

/* ================================================================ Collapse */

export function Collapse({ items = [], ghost, size, style, className, defaultActiveKey }: { items?: { key: string | number; label: ReactNode; children?: ReactNode; extra?: ReactNode }[]; ghost?: boolean; size?: Size; style?: CSSProperties; className?: string; defaultActiveKey?: (string | number)[] | string | number }) {
  const open = new Set(Array.isArray(defaultActiveKey) ? defaultActiveKey : defaultActiveKey !== undefined ? [defaultActiveKey] : []);
  return (
    <div className={cx("ui-collapse", ghost && "is-ghost", size === "small" && "is-small", className)} style={style}>
      {items.map((it) => (
        <details key={it.key} className="ui-collapse-item" open={open.has(it.key)}>
          <summary><FiChevronDown className="ui-collapse-caret" aria-hidden /><span>{it.label}</span>{it.extra && <span className="ui-collapse-extra">{it.extra}</span>}</summary>
          <div className="ui-collapse-body">{it.children}</div>
        </details>
      ))}
    </div>
  );
}

/* ================================================================ Typography */

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="ui-copy" aria-label={done ? "Copied" : "Copy"} title={done ? "Copied" : "Copy"} onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1600); }); }}>{done ? <FiCheck /> : <FiCopy />}</button>;
}
type Copyable = boolean | { text?: string };
const copyText = (c: Copyable | undefined, children: ReactNode) => (typeof c === "object" && c.text) || (typeof children === "string" || typeof children === "number" ? String(children) : "");
function Text({ children, code, copyable, strong, type, className, style }: { children?: ReactNode; code?: boolean; copyable?: Copyable; strong?: boolean; type?: "secondary" | "success" | "warning" | "danger"; className?: string; style?: CSSProperties }) {
  let body: ReactNode = children;
  if (code) body = <code className="ui-code">{body}</code>;
  if (strong) body = <strong>{body}</strong>;
  return <span className={cx("ui-text", type && `is-${type}`, className)} style={style}>{body}{copyable && <Copy text={copyText(copyable, children)} />}</span>;
}
function Paragraph({ children, copyable, className, style }: { children?: ReactNode; copyable?: Copyable; className?: string; style?: CSSProperties }) {
  return <p className={cx("ui-paragraph", className)} style={style}>{children}{copyable && <Copy text={copyText(copyable, children)} />}</p>;
}
function Title({ level = 3, children, className, style }: { level?: 1 | 2 | 3 | 4 | 5; children?: ReactNode; className?: string; style?: CSSProperties }) {
  const H = `h${level}` as "h1";
  return <H className={cx("ui-title", className)} style={style}>{children}</H>;
}
export const Typography = { Text, Paragraph, Title };

/** Theme hook-up: the kit reads CSS variables, so this only sets the accent colour. */
export function ConfigProvider({ theme, children }: { theme?: { token?: { colorPrimary?: string } }; children?: ReactNode }) {
  const accent = theme?.token?.colorPrimary;
  return accent ? <div style={{ display: "contents", "--ui-accent": accent } as CSSProperties}>{children}</div> : <>{children}</>;
}

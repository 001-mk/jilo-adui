"use client";
import { createContext, isValidElement, useContext, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Dialog, DropdownMenu, Popover as RPopover, Tooltip as RTooltip, VisuallyHidden } from "radix-ui";
import { FiAlertCircle, FiAlertTriangle, FiCheckCircle, FiChevronLeft, FiChevronRight, FiInfo, FiLoader, FiX, FiXCircle } from "react-icons/fi";
import { Button, type ButtonProps } from "./controls";
import { cx } from "./util";

/** Radix triggers need an element that accepts props and a ref; wrap text or fragments in a span. */
const asTrigger = (child: ReactNode) => (isValidElement(child) && typeof child.type !== "symbol" ? child : <span className="ui-trigger">{child}</span>);

/* ================================================================ Modal */

export interface ModalProps {
  open?: boolean;
  title?: ReactNode;
  onOk?: (e?: unknown) => void;
  onCancel?: (e?: unknown) => void;
  okText?: ReactNode;
  cancelText?: ReactNode;
  confirmLoading?: boolean;
  okButtonProps?: Partial<ButtonProps>;
  cancelButtonProps?: Partial<ButtonProps>;
  okType?: "primary" | "danger";
  footer?: ReactNode | null | false;
  width?: number | string;
  closable?: boolean;
  mask?: boolean | { closable?: boolean };
  maskClosable?: boolean;
  keyboard?: boolean;
  centered?: boolean;
  className?: string;
  afterOpenChange?: (open: boolean) => void;
  afterClose?: () => void;
  /** kept for antd compatibility: content is mounted while open and form state lives in the form instance */
  forceRender?: boolean;
  destroyOnHidden?: boolean;
  zIndex?: number;
  styles?: { body?: CSSProperties };
  children?: ReactNode;
}

export function ModalBase({ open = false, title, onOk, onCancel, okText = "OK", cancelText = "Cancel", confirmLoading, okButtonProps, cancelButtonProps, okType, footer, width = 520, closable = true, mask, maskClosable, keyboard = true, centered, className, afterOpenChange, afterClose, zIndex, styles, children }: ModalProps) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; if (!open) return; }
    afterOpenChange?.(open);
    if (!open) afterClose?.();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- fire only on open changes
  const closeOnMask = maskClosable ?? (typeof mask === "object" ? mask.closable !== false : true);
  const defaultFooter = (
    <>
      <Button {...cancelButtonProps} onClick={(e) => onCancel?.(e)}>{cancelText}</Button>
      <Button type="primary" danger={okType === "danger"} loading={confirmLoading} {...okButtonProps} onClick={(e) => onOk?.(e)}>{okText}</Button>
    </>
  );
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onCancel?.(); }}>
      <Dialog.Portal>
        {mask !== false && <Dialog.Overlay className="ui-overlay" style={zIndex ? { zIndex } : undefined} />}
        <Dialog.Content className={cx("ui-modal", centered && "is-centered", className)} style={{ width: typeof width === "number" ? `min(${width}px, calc(100vw - 32px))` : width, ...(zIndex ? { zIndex: zIndex + 1 } : {}) }}
          aria-describedby={undefined}
          onEscapeKeyDown={(e) => { if (!keyboard) e.preventDefault(); }}
          onPointerDownOutside={(e) => { if (!closeOnMask) e.preventDefault(); }}
          onInteractOutside={(e) => { if ((e.target as HTMLElement)?.closest?.(".ui-toaster")) e.preventDefault(); }}>
          {title ? <Dialog.Title className="ui-modal-title">{title}</Dialog.Title> : <VisuallyHidden.Root><Dialog.Title>Dialog</Dialog.Title></VisuallyHidden.Root>}
          {closable && <Dialog.Close className="ui-modal-close" aria-label="Close"><FiX /></Dialog.Close>}
          <div className="ui-modal-body" style={styles?.body}>{children}</div>
          {footer !== null && footer !== false && <div className="ui-modal-footer">{footer === undefined ? defaultFooter : footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export interface ConfirmConfig { title?: ReactNode; content?: ReactNode; onOk?: () => unknown; onCancel?: () => void; okText?: ReactNode; cancelText?: ReactNode; okButtonProps?: Partial<ButtonProps>; okType?: "primary" | "danger"; width?: number; icon?: ReactNode; type?: "confirm" | "info" | "success" | "error" | "warning" }

function ConfirmDialog({ cfg, onDone }: { cfg: ConfirmConfig; onDone: () => void }) {
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const close = () => { setOpen(false); setTimeout(onDone, 220); };
  const alertOnly = cfg.type && cfg.type !== "confirm";
  const danger = cfg.okType === "danger" || cfg.okButtonProps?.danger;
  const icon = cfg.icon ?? (cfg.type === "error" ? <FiXCircle /> : cfg.type === "success" ? <FiCheckCircle /> : cfg.type === "info" ? <FiInfo /> : danger ? <FiAlertTriangle /> : <FiAlertCircle />);
  const ok = async () => {
    try { setBusy(true); await cfg.onOk?.(); close(); } catch { /* keep open: the caller reports the error */ } finally { setBusy(false); }
  };
  return (
    <ModalBase open={open} width={cfg.width ?? 440} closable={false} onCancel={() => { if (busy) return; cfg.onCancel?.(); close(); }} className="ui-confirm"
      footer={<>{!alertOnly && <Button onClick={() => { cfg.onCancel?.(); close(); }} disabled={busy}>{cfg.cancelText ?? "Cancel"}</Button>}<Button type="primary" loading={busy} {...cfg.okButtonProps} danger={danger} onClick={() => void ok()} autoFocus>{cfg.okText ?? "OK"}</Button></>}>
      <div className={cx("ui-confirm-row", danger && "is-danger", cfg.type && `is-${cfg.type}`)}>
        <span className="ui-confirm-icon" aria-hidden>{icon}</span>
        <div><div className="ui-confirm-title">{cfg.title}</div>{cfg.content && <div className="ui-confirm-content">{cfg.content}</div>}</div>
      </div>
    </ModalBase>
  );
}

const imperative = (cfg: ConfirmConfig) => {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const destroy = () => { root.unmount(); host.remove(); };
  root.render(<ConfirmDialog cfg={cfg} onDone={destroy} />);
  return { destroy };
};

type ModalType = typeof ModalBase & { confirm: (c: ConfirmConfig) => { destroy: () => void }; info: typeof imperative; success: typeof imperative; error: typeof imperative; warning: typeof imperative };
export const Modal = ModalBase as ModalType;
Modal.confirm = (c) => imperative({ ...c, type: "confirm" });
Modal.info = (c) => imperative({ ...c, type: "info" });
Modal.success = (c) => imperative({ ...c, type: "success" });
Modal.error = (c) => imperative({ ...c, type: "error" });
Modal.warning = (c) => imperative({ ...c, type: "warning" });

/* ================================================================ Drawer */

export interface DrawerProps { open?: boolean; onClose?: () => void; title?: ReactNode; extra?: ReactNode; footer?: ReactNode; size?: "default" | "large" | number; width?: number | string; placement?: "right" | "left" | "bottom" | "top"; closable?: boolean; rootClassName?: string; className?: string; styles?: { body?: CSSProperties; header?: CSSProperties }; destroyOnHidden?: boolean; forceRender?: boolean; children?: ReactNode }

export function Drawer({ open = false, onClose, title, extra, footer, size = "default", width, placement = "right", closable = true, rootClassName, className, styles, children }: DrawerProps) {
  const w = width ?? (typeof size === "number" ? size : size === "large" ? 760 : 420);
  const horizontal = placement === "left" || placement === "right";
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className={cx("ui-overlay", rootClassName)} />
        <Dialog.Content className={cx("ui-drawer", `ui-drawer-${placement}`, className)} style={horizontal ? { width: typeof w === "number" ? `min(${w}px, 100vw)` : w } : undefined} aria-describedby={undefined}
          onInteractOutside={(e) => { if ((e.target as HTMLElement)?.closest?.(".ui-toaster")) e.preventDefault(); }}>
          <header className="ui-drawer-header" style={styles?.header}>
            {closable && <Dialog.Close className="ui-drawer-close" aria-label="Close"><FiX /></Dialog.Close>}
            {title ? <Dialog.Title className="ui-drawer-title">{title}</Dialog.Title> : <VisuallyHidden.Root><Dialog.Title>Panel</Dialog.Title></VisuallyHidden.Root>}
            {extra && <div className="ui-drawer-extra">{extra}</div>}
          </header>
          <div className="ui-drawer-body" style={styles?.body}>{children}</div>
          {footer && <footer className="ui-drawer-footer">{footer}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ================================================================ Tooltip / Popover / Popconfirm */

type Placement = "top" | "bottom" | "left" | "right" | "topLeft" | "topRight" | "bottomLeft" | "bottomRight" | "leftTop" | "rightTop";
const place = (p?: Placement) => {
  const side = (p?.match(/^(top|bottom|left|right)/)?.[1] ?? "top") as "top" | "bottom" | "left" | "right";
  const align: "start" | "end" | "center" = p?.endsWith("Left") || p?.endsWith("Top") ? "start" : p?.endsWith("Right") || p?.endsWith("Bottom") ? "end" : "center";
  return { side, align };
};

export function Tooltip({ title, placement, children, open }: { title?: ReactNode; placement?: Placement; children?: ReactNode; open?: boolean }) {
  if (title === undefined || title === null || title === "" || title === false) return <>{children}</>;
  const { side, align } = place(placement);
  return (
    <RTooltip.Provider delayDuration={250} skipDelayDuration={150}>
      <RTooltip.Root open={open}>
        {/* A wrapper keeps tooltips working on disabled buttons, which swallow pointer events. */}
        <RTooltip.Trigger asChild><span className="ui-tip-anchor">{children}</span></RTooltip.Trigger>
        <RTooltip.Portal>
          <RTooltip.Content className="ui-tooltip" side={side} align={align} sideOffset={6} collisionPadding={8}>{title}<RTooltip.Arrow className="ui-tooltip-arrow" /></RTooltip.Content>
        </RTooltip.Portal>
      </RTooltip.Root>
    </RTooltip.Provider>
  );
}

export function Popover({ content, title, trigger: _t = "click", placement = "bottom", open, onOpenChange, children, className }: { content?: ReactNode; title?: ReactNode; trigger?: "click" | "hover" | "focus"; placement?: Placement; open?: boolean; onOpenChange?: (o: boolean) => void; children?: ReactNode; className?: string }) {
  const { side, align } = place(placement);
  return (
    <RPopover.Root open={open} onOpenChange={onOpenChange}>
      <RPopover.Trigger asChild>{asTrigger(children)}</RPopover.Trigger>
      <RPopover.Portal>
        <RPopover.Content className={cx("ui-pop", "ui-popover", className)} side={side} align={align} sideOffset={8} collisionPadding={8}>
          {title && <div className="ui-popover-title">{title}</div>}
          {content}
        </RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  );
}

export function Popconfirm({ title, description, onConfirm, onCancel, okText = "Yes", cancelText = "No", okButtonProps, placement = "top", disabled, children, icon }: { title?: ReactNode; description?: ReactNode; onConfirm?: (e?: unknown) => unknown; onCancel?: () => void; okText?: ReactNode; cancelText?: ReactNode; okButtonProps?: Partial<ButtonProps>; placement?: Placement; disabled?: boolean; children?: ReactNode; icon?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { side, align } = place(placement);
  if (disabled) return <>{children}</>;
  const confirm = async () => { try { setBusy(true); await onConfirm?.(); setOpen(false); } finally { setBusy(false); } };
  return (
    <RPopover.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) onCancel?.(); }}>
      <RPopover.Trigger asChild>{asTrigger(children)}</RPopover.Trigger>
      <RPopover.Portal>
        <RPopover.Content className="ui-pop ui-popconfirm" side={side} align={align} sideOffset={8} collisionPadding={8} role="alertdialog" aria-label={typeof title === "string" ? title : "Confirm"}>
          <div className="ui-popconfirm-row"><span className="ui-popconfirm-icon" aria-hidden>{icon ?? <FiAlertCircle />}</span><div><div className="ui-popconfirm-title">{title}</div>{description && <div className="ui-popconfirm-desc">{description}</div>}</div></div>
          <div className="ui-popconfirm-actions">
            <Button size="small" onClick={() => { setOpen(false); onCancel?.(); }}>{cancelText}</Button>
            <Button size="small" type="primary" loading={busy} {...okButtonProps} onClick={() => void confirm()}>{okText}</Button>
          </div>
        </RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  );
}

/* ================================================================ Dropdown */

export interface MenuItem { key?: string | number; label?: ReactNode; icon?: ReactNode; danger?: boolean; disabled?: boolean; onClick?: (info: { key: string }) => void; type?: "divider" | "group"; children?: MenuItem[] }
export function Dropdown({ menu, trigger: _t, placement = "bottomLeft", children, disabled }: { menu: { items?: (MenuItem | null)[]; onClick?: (info: { key: string }) => void }; trigger?: ("click" | "hover" | "contextMenu")[]; placement?: Placement; children?: ReactNode; disabled?: boolean }) {
  const { side, align } = place(placement);
  const items = (menu.items ?? []).filter((i): i is MenuItem => !!i);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild disabled={disabled}>{asTrigger(children)}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="ui-pop ui-menu" side={side} align={align} sideOffset={6} collisionPadding={8}>
          {items.map((i, n) => i.type === "divider" ? <DropdownMenu.Separator key={i.key ?? `sep-${n}`} className="ui-menu-sep" />
            : <DropdownMenu.Item key={i.key ?? n} disabled={i.disabled} className={cx("ui-menu-item", i.danger && "is-danger")} onSelect={() => { const info = { key: String(i.key) }; i.onClick?.(info); menu.onClick?.(info); }}>
              {i.icon && <span className="ui-menu-icon">{i.icon}</span>}<span>{i.label}</span>
            </DropdownMenu.Item>)}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/* ================================================================ Tabs */

export interface TabItem { key: string; label: ReactNode; children?: ReactNode; disabled?: boolean; icon?: ReactNode }
export function Tabs({ items = [], activeKey, defaultActiveKey, onChange, className, size, tabBarExtraContent, destroyOnHidden }: { items?: TabItem[]; activeKey?: string; defaultActiveKey?: string; onChange?: (key: string) => void; className?: string; size?: "small" | "middle" | "large"; tabBarExtraContent?: ReactNode; destroyOnHidden?: boolean }) {
  const [own, setOwn] = useState(defaultActiveKey ?? items[0]?.key);
  const cur = activeKey ?? own;
  const [seen, setSeen] = useState(() => new Set([cur]));
  if (cur && !seen.has(cur)) setSeen(new Set(seen).add(cur));
  const base = useId();
  const bar = useRef<HTMLDivElement>(null);
  const pick = (k: string) => { setOwn(k); onChange?.(k); };
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const enabled = items.filter((i) => !i.disabled);
    const idx = enabled.findIndex((i) => i.key === cur);
    const next = enabled[(idx + (e.key === "ArrowRight" ? 1 : -1) + enabled.length) % enabled.length];
    pick(next.key);
    requestAnimationFrame(() => bar.current?.querySelector<HTMLElement>(`[aria-selected=true]`)?.focus());
  };
  return (
    <div className={cx("ui-tabs", size === "small" && "ui-tabs-small", className)}>
      <div className="ui-tabs-bar">
        <div ref={bar} role="tablist" className="ui-tabs-list" onKeyDown={onKey}>
          {items.map((i) => <button key={i.key} id={`${base}-t-${i.key}`} type="button" role="tab" aria-selected={i.key === cur} aria-controls={`${base}-p-${i.key}`} tabIndex={i.key === cur ? 0 : -1} disabled={i.disabled} className={cx("ui-tab", i.key === cur && "is-active")} onClick={() => pick(i.key)}>{i.icon}{i.label}</button>)}
        </div>
        {tabBarExtraContent && <div className="ui-tabs-extra">{tabBarExtraContent}</div>}
      </div>
      {items.map((i) => (i.key === cur || (!destroyOnHidden && seen.has(i.key))) && (
        <div key={i.key} id={`${base}-p-${i.key}`} role="tabpanel" aria-labelledby={`${base}-t-${i.key}`} hidden={i.key !== cur} className="ui-tab-panel">{i.children}</div>
      ))}
    </div>
  );
}

/* ================================================================ message / notification */

type ToastKind = "success" | "error" | "warning" | "info" | "loading";
interface Toast { id: number; kind: ToastKind; content: ReactNode; title?: ReactNode; duration: number; closing?: boolean }
let toasts: Toast[] = [];
let nextId = 1;
const subs = new Set<() => void>();
const publish = () => subs.forEach((s) => s());
let mounted = false;

function Toaster() {
  const [, setTick] = useState(0);
  useEffect(() => { const s = () => setTick((t) => t + 1); subs.add(s); return () => { subs.delete(s); }; }, []);
  const icon = (k: ToastKind) => k === "success" ? <FiCheckCircle /> : k === "error" ? <FiXCircle /> : k === "warning" ? <FiAlertTriangle /> : k === "loading" ? <FiLoader className="ui-spin-icon" /> : <FiInfo />;
  return (
    <div className="ui-toaster" aria-live="polite" role="status">
      {toasts.map((t) => (
        <div key={t.id} className={cx("ui-toast", `is-${t.kind}`, t.closing && "is-closing", t.title !== undefined && "has-title")} role={t.kind === "error" ? "alert" : undefined}>
          <span className="ui-toast-icon">{icon(t.kind)}</span>
          <div className="ui-toast-text">{t.title !== undefined && <strong>{t.title}</strong>}<span>{t.content}</span></div>
          <button type="button" className="ui-toast-close" aria-label="Dismiss" onClick={() => dismiss(t.id)}><FiX /></button>
        </div>
      ))}
    </div>
  );
}

function ensureToaster() {
  if (mounted || typeof document === "undefined") return;
  mounted = true;
  const host = document.createElement("div");
  host.className = "ui-toaster-host";
  document.body.appendChild(host);
  createRoot(host).render(<Toaster />);
}

function dismiss(id: number) {
  toasts = toasts.map((t) => (t.id === id ? { ...t, closing: true } : t));
  publish();
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); publish(); }, 200);
}

type MessageArg = ReactNode | { content: ReactNode; duration?: number; key?: string | number };
function show(kind: ToastKind, arg: MessageArg, duration?: number, title?: ReactNode) {
  ensureToaster();
  const isObj = !!arg && typeof arg === "object" && !isValidElement(arg) && "content" in (arg as object);
  const content = isObj ? (arg as { content: ReactNode }).content : (arg as ReactNode);
  const secs = (isObj ? (arg as { duration?: number }).duration : undefined) ?? duration ?? (kind === "error" ? 5 : kind === "loading" ? 0 : 3);
  const id = nextId++;
  toasts = [...toasts.slice(-4), { id, kind, content, title, duration: secs }];
  publish();
  if (secs > 0) setTimeout(() => dismiss(id), secs * 1000);
  const close = () => dismiss(id);
  return Object.assign(close, { then: (fn: () => void) => { setTimeout(fn, secs * 1000); } });
}

export const message = {
  success: (c: MessageArg, d?: number) => show("success", c, d),
  error: (c: MessageArg, d?: number) => show("error", c, d),
  warning: (c: MessageArg, d?: number) => show("warning", c, d),
  info: (c: MessageArg, d?: number) => show("info", c, d),
  loading: (c: MessageArg, d?: number) => show("loading", c, d),
  open: (c: { type?: ToastKind; content: ReactNode; duration?: number }) => show(c.type ?? "info", c.content, c.duration),
  destroy: () => { toasts = []; publish(); },
};

interface NotifyArgs { message?: ReactNode; title?: ReactNode; description?: ReactNode; duration?: number }
const notify = (kind: ToastKind) => (a: NotifyArgs) => show(kind, a.description ?? "", a.duration ?? 4.5, a.title ?? a.message);
export const notification = { open: notify("info"), info: notify("info"), success: notify("success"), error: notify("error"), warning: notify("warning"), destroy: message.destroy };

/* ================================================================ Image + preview */

interface GroupCtx { register: (src: string) => () => void; open: (src: string) => void }
const PreviewGroupCtx = createContext<GroupCtx | null>(null);

function Lightbox({ srcs, index, onIndex, onClose }: { srcs: string[]; index: number | null; onIndex: (i: number) => void; onClose: () => void }) {
  const open = index !== null && !!srcs[index];
  useEffect(() => {
    if (!open || srcs.length < 2) return;
    const k = (e: KeyboardEvent) => { if (e.key === "ArrowRight") onIndex(((index ?? 0) + 1) % srcs.length); if (e.key === "ArrowLeft") onIndex(((index ?? 0) - 1 + srcs.length) % srcs.length); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, index, srcs.length, onIndex]);
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="ui-overlay ui-lightbox-overlay" />
        <Dialog.Content className="ui-lightbox" aria-describedby={undefined} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
          <VisuallyHidden.Root><Dialog.Title>Image preview</Dialog.Title></VisuallyHidden.Root>
          {open && <img src={srcs[index]} alt="" />}
          <Dialog.Close className="ui-lightbox-btn ui-lightbox-close" aria-label="Close preview"><FiX /></Dialog.Close>
          {srcs.length > 1 && <>
            <button type="button" className="ui-lightbox-btn ui-lightbox-prev" aria-label="Previous image" onClick={() => onIndex(((index ?? 0) - 1 + srcs.length) % srcs.length)}><FiChevronLeft /></button>
            <button type="button" className="ui-lightbox-btn ui-lightbox-next" aria-label="Next image" onClick={() => onIndex(((index ?? 0) + 1) % srcs.length)}><FiChevronRight /></button>
            <span className="ui-lightbox-count">{(index ?? 0) + 1} / {srcs.length}</span>
          </>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PreviewGroup({ children }: { children?: ReactNode }) {
  const [srcs, setSrcs] = useState<string[]>([]);
  const [index, setIndex] = useState<number | null>(null);
  const list = useRef<string[]>([]);
  // Stable context: the callbacks only touch the ref and state setters when called, never during render.
  const [ctx] = useState<GroupCtx>(() => ({
    register: (src) => { list.current = [...list.current, src]; setSrcs(list.current); return () => { const i = list.current.indexOf(src); if (i >= 0) { list.current = list.current.filter((_, j) => j !== i); setSrcs(list.current); } }; },
    open: (src) => setIndex(Math.max(0, list.current.indexOf(src))),
  }));
  return <PreviewGroupCtx.Provider value={ctx}>{children}<Lightbox srcs={srcs} index={index} onIndex={setIndex} onClose={() => setIndex(null)} /></PreviewGroupCtx.Provider>;
}

export interface ImageProps { src?: string; alt?: string; width?: number | string; height?: number | string; style?: CSSProperties; className?: string; preview?: boolean; fallback?: string; loading?: "lazy" | "eager" }
function ImageBase({ src, alt = "", width, height, style, className, preview = true, fallback, loading = "lazy" }: ImageProps) {
  const group = useContext(PreviewGroupCtx);
  const [solo, setSolo] = useState(false);
  const [broken, setBroken] = useState(false);
  useEffect(() => (group && src ? group.register(src) : undefined), [group, src]);
  const shown = broken && fallback ? fallback : src;
  const img = <img src={shown} alt={alt} width={width} height={height} loading={loading} decoding="async" onError={() => setBroken(true)} className={cx("ui-image", className)} style={{ objectFit: "cover", ...style }} />;
  if (!preview || !src) return img;
  return <>
    <button type="button" className="ui-image-btn" aria-label={alt ? `Preview ${alt}` : "Preview image"} onClick={() => (group ? group.open(src) : setSolo(true))}>{img}</button>
    {!group && <Lightbox srcs={[src]} index={solo ? 0 : null} onIndex={() => undefined} onClose={() => setSolo(false)} />}
  </>;
}
type ImageType = typeof ImageBase & { PreviewGroup: typeof PreviewGroup };
export const Image = ImageBase as ImageType;
Image.PreviewGroup = PreviewGroup;

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Button, Empty, Image, Skeleton, Tag, message } from "../ui";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../types/auth";
import { FiArrowLeft, FiArrowRight, FiImage, FiTrash2, FiUploadCloud } from "react-icons/fi";
import { getAuthError } from "../api/auth";
import { titleCase, uploadImage, type UploadFolder } from "../api/admin";

export function PageHero({ kicker, title, description, children }: { kicker: string; title: string; description: string; children?: ReactNode }) {
  return <section className="hero-row"><div><span className="page-kicker">{kicker}</span><h2>{title}</h2><p>{description}</p></div>{children && <div className="hero-actions">{children}</div>}</section>;
}

/** Loading / error / content switch for a react-query result. */
export function QueryView({ query, label, children }: { query: { isLoading: boolean; isError: boolean; refetch: () => unknown }; label: string; children: ReactNode }) {
  if (query.isLoading) return <Skeleton active paragraph={{ rows: 7 }} />;
  if (query.isError) return <Empty description={<span>Could not load {label}. <Button type="link" onClick={() => query.refetch()}>Retry</Button></span>} />;
  return <>{children}</>;
}

const STATUS_COLORS: Record<string, string> = {
  active: "green", approved: "green", published: "green", paid: "green", delivered: "green", completed: "green", closed: "default", processed: "green",
  pending: "orange", pending_review: "orange", pending_payment: "orange", awaiting_payment: "orange", new: "blue", in_progress: "blue", placed: "blue", confirmed: "blue", processing: "blue", shipped: "geekblue", out_for_delivery: "geekblue", draft: "default",
  requested: "orange", received: "cyan", none: "default",
  rejected: "red", suspended: "red", cancelled: "red", failed: "red", hidden: "red", returned: "volcano", refunded: "purple", partially_refunded: "purple", archived: "default", deleted: "default",
};
export const StatusTag = ({ value }: { value: string }) => <Tag color={STATUS_COLORS[value] ?? "default"}>{titleCase(value)}</Tag>;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Form control holding an uploaded image URL (or a list of them with `multiple`). */
export function ImageInput({ folder, value, onChange, multiple, max = 10, disabled, onBusy }: { onBusy?: (busy: boolean) => void; folder: UploadFolder; value?: string | string[] | null; onChange?: (value: string | string[] | null) => void; multiple?: boolean; max?: number; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState(false);
  const [progress, setProgress] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const dragging = useRef<string | null>(null);
  const gallery = multiple && folder === "products";
  const urls = (Array.isArray(value) ? value : value ? [value] : []).filter(Boolean);
  const set = (next: string[]) => onChange?.(multiple ? next : next[0] ?? null);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const upload = async (files: File[]) => {
    if (busy || disabled || !files.length) return;
    const room = multiple ? max - urls.length : 1;
    if (files.length > room) message.warning(`Only the first ${room} photos will be uploaded.`);
    setBusy(true);
    onBusy?.(true);
    try {
      const next = multiple ? [...urls] : [];
      // Keep the selected order (first photo is the cover) and commit the batch once.
      for (const [i, file] of files.slice(0, room).entries()) {
        if (!active.current) return;
        setProgress(`Uploading ${i + 1} of ${Math.min(room, files.length)}`);
        if (!IMAGE_TYPES.includes(file.type)) { message.warning(`${file.name} is not a supported image`); continue; }
        if (file.size > 20 * 1024 * 1024) { message.warning(`${file.name} exceeds 20 MB`); continue; }
        try {
          const url = await uploadImage(folder, file);
          if (!next.includes(url)) next.push(url);
        } catch (e) { if (active.current) message.error(getAuthError(e)); }
      }
      if (active.current && next.length > (multiple ? urls.length : 0)) set(next);
    } finally {
      if (active.current) { setBusy(false); onBusy?.(false); }
    }
  };
  const move = (from: number, to: number) => {
    if (busy || disabled || from < 0 || to < 0 || to >= urls.length || from === to) return;
    const next = [...urls];
    next.splice(to, 0, next.splice(from, 1)[0]);
    set(next);
  };
  const room = multiple ? urls.length < max : !urls.length;
  return <div className={gallery ? "product-gallery" : undefined}>
    <div className="image-input">
      <Image.PreviewGroup>{urls.map((url, i) => <div key={url} className={gallery ? "gallery-item" : undefined}
        draggable={!!gallery && !disabled && !busy}
        onDragStart={e => {
          if (!gallery || disabled || busy) { e.preventDefault(); return; }
          dragging.current = url;
          e.dataTransfer.setData("application/x-gallery-index", String(i));
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => { dragging.current = null; }}
        onDragOver={e => { if (dragging.current) e.preventDefault(); }}
        onDrop={e => {
          e.preventDefault();
          if (dragging.current) move(urls.indexOf(dragging.current), i);
          dragging.current = null;
        }}>
        <div className="image-tile">
          <Image src={url} alt={gallery ? `Product photo ${i + 1}` : ""} width={96} height={96} style={{ objectFit: "cover" }} />
          {!disabled && <Button size="small" danger shape="circle" icon={<FiTrash2 />} aria-label={gallery ? `Remove photo ${i + 1}` : "Remove image"} disabled={busy} onClick={() => set(urls.filter(u => u !== url))} />}
        </div>
        {gallery && !disabled && <div className="gallery-actions">
          <button type="button" disabled={busy || !i} aria-label={`Move photo ${i + 1} earlier`} onClick={() => move(i, i - 1)}><FiArrowLeft /></button>
          <span>{i ? i + 1 : "Cover"}</span>
          <button type="button" disabled={busy || i === urls.length - 1} aria-label={`Move photo ${i + 1} later`} onClick={() => move(i, i + 1)}><FiArrowRight /></button>
        </div>}
      </div>)}</Image.PreviewGroup>
      {!disabled && room && <>
        <input ref={picker} type="file" hidden multiple={multiple} disabled={busy} accept={IMAGE_TYPES.join(",")}
          onChange={e => { const files = Array.from(e.target.files ?? []); e.target.value = ""; void upload(files); }} />
        <button type="button" className={"image-drop" + (hover ? " is-over" : "")} disabled={busy}
          onClick={() => picker.current?.click()}
          onDragOver={e => { e.preventDefault(); if (e.dataTransfer.types.includes("Files")) setHover(true); }}
          onDragLeave={() => setHover(false)}
          onDrop={e => { e.preventDefault(); setHover(false); void upload(Array.from(e.dataTransfer.files)); }}>
          {busy ? <FiUploadCloud className="spin" /> : <FiImage />}
          <span aria-live="polite">{busy ? progress : gallery ? "Drop photos or browse" : "Upload"}</span>
          {gallery && <small>JPG, PNG, WebP · 20 MB each</small>}
        </button>
      </>}
    </div>
    {gallery && <p className="modal-copy">{urls.length} / {max} photos · Drag to reorder or use the arrows. The first photo is the cover.</p>}
  </div>;
}

/** Money features need two-factor sign-in (MFA_REQUIRED_FOR_MONEY on the API). */
export function MfaNotice({ action }: { action: string }) {
  const enabled = useSelector((s: RootState) => s.auth_slice.value.mfaEnabled);
  if (enabled) return null;
  return <Alert className="page-alert" type="warning" showIcon message="Two-factor authentication required" description={<span>Turn on two-factor sign-in in <Link to="/settings">Settings</Link> to {action}.</span>} />;
}

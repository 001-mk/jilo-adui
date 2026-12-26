import { useState, type ReactNode } from "react";
import { Alert, Button, Empty, Image, Skeleton, Tag, Upload, message } from "../ui";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../types/auth";
import { FiImage, FiTrash2, FiUploadCloud } from "react-icons/fi";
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
export function ImageInput({ folder, value, onChange, multiple, max = 10, disabled }: { folder: UploadFolder; value?: string | string[] | null; onChange?: (value: string | string[] | null) => void; multiple?: boolean; max?: number; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const urls = (Array.isArray(value) ? value : value ? [value] : []).filter(Boolean);
  const set = (next: string[]) => onChange?.(multiple ? next : next[0] ?? null);
  const upload = async (file: File) => {
    if (!IMAGE_TYPES.includes(file.type)) return message.warning(`${file.name} is not a supported image`);
    if (file.size > 20 * 1024 * 1024) return message.warning("Images must be 20 MB or smaller");
    setBusy(true);
    try { const url = await uploadImage(folder, file); set(multiple ? [...urls, url].slice(0, max) : [url]); } catch (e) { message.error(getAuthError(e)); } finally { setBusy(false); }
  };
  return <div className="image-input">
    <Image.PreviewGroup>{urls.map((url) => <div className="image-tile" key={url}><Image src={url} alt="" width={96} height={96} style={{ objectFit: "cover" }} />{!disabled && <Button size="small" danger shape="circle" icon={<FiTrash2 />} aria-label="Remove image" onClick={() => set(urls.filter((u) => u !== url))} />}</div>)}</Image.PreviewGroup>
    {!disabled && (multiple ? urls.length < max : urls.length === 0) && <Upload accept={IMAGE_TYPES.join(",")} showUploadList={false} multiple={multiple} beforeUpload={(file) => { void upload(file); return false; }}>
      <button type="button" className="image-drop" disabled={busy}>{busy ? <FiUploadCloud className="spin" /> : <FiImage />}<span>{busy ? "Uploading…" : "Upload"}</span></button>
    </Upload>}
  </div>;
}

/** Money features need two-factor sign-in (MFA_REQUIRED_FOR_MONEY on the API). */
export function MfaNotice({ action }: { action: string }) {
  const enabled = useSelector((s: RootState) => s.auth_slice.value.mfaEnabled);
  if (enabled) return null;
  return <Alert className="page-alert" type="warning" showIcon message="Two-factor authentication required" description={<span>Turn on two-factor sign-in in <Link to="/settings">Settings</Link> to {action}.</span>} />;
}

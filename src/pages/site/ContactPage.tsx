import { createElement, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Alert, Button, Empty, Form, Input, Popover, Space, Switch, Tag, Tooltip, message, type FormInstance } from "../../ui";
import { FiArrowDown, FiArrowUp, FiClock, FiExternalLink, FiImage, FiLink, FiMail, FiMapPin, FiPhone, FiPlus, FiRotateCcw, FiSearch, FiTrash2, FiUploadCloud, FiUserCheck, FiX } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa6";
import { getAuthError } from "../../api/auth";
import { uploadImage } from "../../api/admin";
import { siteApi, type ContactSettings, type SiteSettings } from "../../api/operations";
import { SOCIAL_ICON_GROUPS, SOCIAL_ICONS, socialIconByKey, socialIconForUrl, type SocialIconDef } from "../../helper/socialIcons";
import { PageHero, QueryView } from "../../components/ui";

const STORE_URL = (import.meta.env.VITE_STOREFRONT_URL as string | undefined)?.replace(/\/+$/, "") ?? "";

const MAX_LINKS = 20;
const iconOf = (key?: string) => { const d = socialIconByKey(key); return d ? createElement(d.icon) : null; };

/** Searchable grid of built-in social media icons. */
function IconGallery({ selected, suggested, onPick }: { selected?: string; suggested?: SocialIconDef; onPick: (key: string) => void }) {
  const [q, setQ] = useState("");
  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const hits = term ? SOCIAL_ICONS.filter((i) => i.name.toLowerCase().includes(term) || i.key.includes(term)) : SOCIAL_ICONS;
    return SOCIAL_ICON_GROUPS.map((g) => ({ g, items: hits.filter((i) => i.group === g) })).filter((x) => x.items.length);
  }, [q]);
  const tile = (i: SocialIconDef) => <button key={i.key} type="button" className={`icon-tile${i.key === selected ? " is-selected" : ""}`} title={i.name} aria-label={i.name} aria-pressed={i.key === selected} onClick={() => onPick(i.key)}>{createElement(i.icon)}</button>;
  return <div className="icon-gallery">
    <Input autoFocus allowClear prefix={<FiSearch />} placeholder={`Search ${SOCIAL_ICONS.length} icons`} value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="icon-gallery-scroll">
      {suggested && !q && <><p className="icon-gallery-group">Matches this link</p><div className="icon-grid">{tile(suggested)}</div></>}
      {groups.map(({ g, items }) => <div key={g}><p className="icon-gallery-group">{g}</p><div className="icon-grid">{items.map(tile)}</div></div>)}
      {groups.length === 0 && <p className="modal-copy">No icon called &ldquo;{q}&rdquo;. Upload your own logo instead.</p>}
    </div>
  </div>;
}

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

/** A link's logo: an icon picked from the gallery, or an uploaded image. Bound to the link's "icon" field; sets "iconUrl" too. */
function LinkLogo({ value, onChange, form, name, label }: { value?: string; onChange?: (v: string | undefined) => void; form: FormInstance<ContactSettings>; name: number; label: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const iconUrl = Form.useWatch(["socialLinks", name, "iconUrl"], form) as string | undefined;
  const url = (Form.useWatch(["socialLinks", name, "url"], form) as string | undefined) ?? "";
  const setUpload = (v?: string) => { form.setFieldValue(["socialLinks", name, "iconUrl"], v); void form.validateFields([["socialLinks", name, "icon"]]).catch(() => undefined); };
  const pickIcon = (key: string) => { onChange?.(key); setUpload(undefined); setOpen(false); };
  const upload = async (file?: File) => {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) return message.warning("Use a PNG, JPG, WebP or GIF image (square works best)");
    if (file.size > 2 * 1024 * 1024) return message.warning("Logos must be 2 MB or smaller");
    setBusy(true); setOpen(false);
    try { const u = await uploadImage("banners", file); onChange?.(undefined); setUpload(u); } catch (e) { message.error(getAuthError(e)); } finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  const has = Boolean(iconUrl || value);
  const content = <div style={{ width: 340 }}>
    <IconGallery selected={iconUrl ? undefined : value} suggested={socialIconForUrl(url)} onPick={pickIcon} />
    <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
      <Button size="small" icon={<FiUploadCloud />} onClick={() => input.current?.click()}>Upload your own logo</Button>
      {has && <Button size="small" danger icon={<FiX />} onClick={() => { onChange?.(undefined); setUpload(undefined); setOpen(false); }}>Remove</Button>}
    </div>
  </div>;
  return <div className="social-logo">
    <Popover open={open} onOpenChange={setOpen} placement="bottomLeft" content={content}>
      <button type="button" className={`social-logo-btn${has ? " has-logo" : ""}`} disabled={busy} aria-label={`${has ? "Change" : "Choose"} icon for ${label || "this link"}`} title={has ? "Change icon" : "Choose an icon or upload a logo"}>
        {busy ? <FiUploadCloud className="spin" /> : iconUrl ? <img src={iconUrl} alt="" /> : iconOf(value) ?? <FiImage />}
      </button>
    </Popover>
    <input ref={input} type="file" accept={LOGO_TYPES.join(",")} hidden onChange={(e) => void upload(e.target.files?.[0])} />
  </div>;
}

/** Empty fields are left out, so they disappear from the shop. */
const clean = (v: ContactSettings): ContactSettings => {
  const socialLinks = (v.socialLinks ?? []).map((l) => ({ label: l.label?.trim() ?? "", url: l.url?.trim() ?? "", ...(l.iconUrl ? { iconUrl: l.iconUrl } : l.icon ? { icon: l.icon } : {}) })).filter((l) => l.url);
  const out: Record<string, unknown> = { socialLinks, showMap: Boolean(v.showMap) };
  for (const k of ["supportEmail", "supportPhone", "whatsapp", "supportHours", "address"] as const) {
    const x = v[k]?.trim().replace(/\s+/g, " ");
    if (x) out[k] = x;
  }
  return out as ContactSettings;
};

const digits = (v?: string) => (v ?? "").replace(/\D/g, "");
/** Same rule as the shop's forms: 7–15 digits, optional +; spaces, dashes and brackets allowed for readability. */
const PHONE_RULE = { validator: async (_: unknown, v?: string) => { if (v?.trim() && (!/^\+?[\d\s()-]+$/.test(v.trim()) || digits(v).length < 7 || digits(v).length > 15)) throw new Error("7–15 digits, optionally starting with +"); } };
/** wa.me needs the country code: "+91 98765 43210", not "98765 43210". */
const WHATSAPP_RULE = { validator: async (_: unknown, v?: string) => {
  if (!v?.trim()) return;
  await PHONE_RULE.validator(_, v);
  if (!v.trim().startsWith("+") && digits(v).length <= 10) throw new Error("Add the country code, e.g. +91 98765 43210");
} };
const mapsUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

/** The shop's Contact us page and footer contact block. Admin and Super Admin only (the API enforces it). */
export default function ContactPage() {
  const client = useQueryClient();
  const q = useQuery({ queryKey: ["site-contact"], queryFn: siteApi.contact });
  // Store name, grievance officer and footer switches, for the preview (the page shows them too).
  const site = useQuery({ queryKey: ["site-settings"], queryFn: siteApi.get, retry: false });
  const [form] = Form.useForm<ContactSettings>();
  useEffect(() => { if (q.data) form.setFieldsValue({ ...q.data, socialLinks: q.data.socialLinks ?? [] }); }, [q.data, form]);
  const save = useMutation({
    mutationFn: (v: ContactSettings) => siteApi.saveContact(clean(v)),
    onSuccess: (data) => {
      client.setQueryData(["site-contact"], data);
      void client.invalidateQueries({ queryKey: ["site-settings"] });
      message.success("Saved. Shoppers see the new details on their next page load (within a minute).");
    },
    onError: (e) => message.error(getAuthError(e)),
  });
  const live = Form.useWatch([], form) as ContactSettings | undefined;
  const dirty = Boolean(q.data && live && JSON.stringify(clean(live)) !== JSON.stringify(clean(q.data)));
  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const whatsapp = digits(live?.whatsapp); const phone = live?.supportPhone?.trim(); const address = live?.address?.trim();

  /** Pasting a link fills in the name and icon when they are still empty. */
  const fillFromUrl = (name: number, url: string) => {
    const hit = socialIconForUrl(url.trim()); if (!hit) return;
    const row = form.getFieldValue(["socialLinks", name]) as { label?: string; icon?: string; iconUrl?: string } | undefined;
    if (!row?.label?.trim()) form.setFieldValue(["socialLinks", name, "label"], hit.name);
    if (!row?.icon && !row?.iconUrl) form.setFieldValue(["socialLinks", name, "icon"], hit.key);
  };

  return <div className="modern-page">
    <PageHero kicker="Administration" title="Contact page" description="Email, phone, WhatsApp, support hours, address, map and social media links shown on the shop's Contact us page and in the footer. Only Admins and Super Admins can change them.">
      {STORE_URL && <Button icon={<FiExternalLink />} href={`${STORE_URL}/contact-us`} target="_blank" rel="noreferrer">View on shop</Button>}
    </PageHero>
    <QueryView query={q} label="contact details">
      <div className="contact-page-grid">
        <article className="panel">
          <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
            <h4 style={{ marginTop: 0 }}>How shoppers reach you</h4>
            <div className="form-grid">
              <Form.Item name="supportEmail" label="Support email" normalize={(v?: string) => v?.trim()} rules={[{ type: "email", message: "Enter a valid email" }]}
                extra={!live?.supportEmail ? "Empty: the shop shows the email set when it was built, if any." : <a href={`mailto:${live.supportEmail}`}>Test: send an email</a>}><Input inputMode="email" placeholder="support@yourshop.com" /></Form.Item>
              <Form.Item name="supportPhone" label="Support phone" rules={[PHONE_RULE]}
                extra={!phone ? "Empty: the shop shows the phone set when it was built, if any." : <span>Shoppers tap it to call: <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone.replace(/[^\d+]/g, "")}</a></span>}><Input inputMode="tel" maxLength={20} placeholder="+91 98765 43210" /></Form.Item>
              <Form.Item name="whatsapp" label="WhatsApp number" rules={[WHATSAPP_RULE]}
                extra={whatsapp ? <span>Opens <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer">wa.me/{whatsapp}</a>: check it opens your business chat.</span> : "With the country code; opens a WhatsApp chat."}><Input inputMode="tel" maxLength={20} placeholder="+91 98765 43210" /></Form.Item>
              <Form.Item name="supportHours" label="Support hours" extra="Include the time zone shoppers should read it in."><Input maxLength={200} placeholder="Mon–Sat, 9 am – 7 pm IST" /></Form.Item>
            </div>
            <Form.Item name="address" label="Address" extra={address ? <a href={mapsUrl(address)} target="_blank" rel="noreferrer"><FiMapPin /> Check it on Google Maps</a> : "Your office or warehouse, as you'd write it on a parcel."}><Input.TextArea rows={3} maxLength={300} showCount /></Form.Item>
            <Form.Item name="showMap" label="Show a map with directions on the contact page" valuePropName="checked" extra={live?.showMap && !address ? "Add an address: without one, no map is shown." : undefined}><Switch /></Form.Item>
            <h4>Social media <small className="modal-copy">(shown on the shop in this order)</small></h4>
            <Form.List name="socialLinks">
              {(fields, { add, remove, move }) => {
                return <>
                  {fields.length === 0 && <Empty description='No social links yet: click "Add link"' />}
                  {fields.length > 0 && <p className="modal-copy" style={{ marginTop: 0 }}>Paste the link: the name and icon fill in by themselves for known sites. Click the square to pick another icon or upload your own logo.</p>}
                  {fields.map(({ key, name }, i) => {
                    const label = live?.socialLinks?.[name]?.label ?? "";
                    return <div key={key} className="social-row">
                      <div>
                        <Form.Item name={[name, "icon"]} rules={[{ validator: async (_: unknown, v?: string) => { if (!v && !form.getFieldValue(["socialLinks", name, "iconUrl"])) throw new Error("Pick an icon"); } }]}><LinkLogo form={form} name={name} label={label} /></Form.Item>
                        <Form.Item name={[name, "iconUrl"]} noStyle><input type="hidden" /></Form.Item>
                      </div>
                      <Form.Item name={[name, "label"]} rules={[{ required: true, whitespace: true, message: "Name it" }, { max: 40 }]}><Input placeholder="Name" maxLength={40} aria-label={`Name of link ${i + 1}`} /></Form.Item>
                      <Form.Item name={[name, "url"]} normalize={(v?: string) => v?.trim()} rules={[{ required: true, message: "Paste the link" }, { pattern: /^https:\/\/[^\s/$.?#].[^\s]*$/, message: "A full link starting with https://" },
                        { validator: async (_: unknown, v?: string) => { const all = (form.getFieldValue("socialLinks") as { url?: string }[] | undefined) ?? []; if (v && all.filter((l) => l?.url?.trim().toLowerCase() === v.toLowerCase()).length > 1) throw new Error("This link is already in the list"); } }]}>
                        <Input placeholder="https://instagram.com/yourshop" maxLength={500} aria-label={`Link ${i + 1}`} onBlur={(e) => fillFromUrl(name, e.target.value)} onPaste={(e) => fillFromUrl(name, e.clipboardData.getData("text"))} />
                      </Form.Item>
                      <Space.Compact>
                        <Tooltip title="Move up"><Button icon={<FiArrowUp />} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="Move up" /></Tooltip>
                        <Tooltip title="Move down"><Button icon={<FiArrowDown />} disabled={i === fields.length - 1} onClick={() => move(i, i + 1)} aria-label="Move down" /></Tooltip>
                        <Tooltip title="Remove"><Button danger icon={<FiTrash2 />} onClick={() => remove(i)} aria-label="Remove link" /></Tooltip>
                      </Space.Compact>
                    </div>;
                  })}
                  <Space wrap style={{ marginBottom: 20 }}>
                    <Button icon={<FiPlus />} disabled={fields.length >= MAX_LINKS} onClick={() => add({ label: "", url: "" })}>Add link</Button>
                    {fields.length >= MAX_LINKS && <small className="modal-copy">Up to {MAX_LINKS} links.</small>}
                  </Space>
                </>;
              }}
            </Form.List>
            <div className="contact-save-bar">
              <Button type="primary" htmlType="submit" loading={save.isPending} disabled={!dirty}>{dirty ? "Save contact page" : "Saved"}</Button>
              {dirty && <Button icon={<FiRotateCcw />} onClick={() => q.data && form.setFieldsValue({ ...q.data, socialLinks: q.data.socialLinks ?? [] })}>Discard changes</Button>}
              {dirty && <Tag color="orange">Unsaved changes</Tag>}
            </div>
          </Form>
        </article>
        <Preview v={live} site={site.data} />
      </div>
    </QueryView>
  </div>;
}

/** Mirrors the "Get in touch" column of the shop's Contact us page. */
function Preview({ v, site }: { v?: ContactSettings; site?: SiteSettings }) {
  const g = site?.general; const footer = site?.footer;
  const whatsapp = digits(v?.whatsapp);
  const rows = [
    v?.supportEmail && { icon: <FiMail />, label: "Email", text: v.supportEmail },
    v?.supportPhone && { icon: <FiPhone />, label: "Phone", text: v.supportPhone },
    whatsapp && { icon: <FaWhatsapp />, label: "WhatsApp", text: v!.whatsapp! },
    v?.supportHours && { icon: <FiClock />, label: "Support hours", text: v.supportHours },
    v?.address && { icon: <FiMapPin />, label: "Address", text: v.address },
  ].filter(Boolean) as { icon: ReactNode; label: string; text: string }[];
  const social = (v?.socialLinks ?? []).filter((l) => l?.url?.startsWith("https://"));
  const logo = (l: { url: string; icon?: string; iconUrl?: string }) => (l.iconUrl ? <img src={l.iconUrl} alt="" style={{ width: 20, height: 20, objectFit: "contain" }} /> : iconOf(l.icon) ?? <FiLink />);
  const grievance = g?.grievanceOfficerName || g?.grievanceOfficerEmail;
  return <aside className="panel contact-preview" aria-label="Preview">
    <h4 style={{ marginTop: 0 }}>Preview</h4>
    <p className="modal-copy">The &ldquo;Get in touch&rdquo; column of the shop&apos;s Contact us page, next to the message form.</p>
    {rows.length === 0 && <Alert type="info" showIcon message="Only the message form is shown" description="Unless the shop was built with a fallback email or phone." />}
    <ul className="contact-preview-list">
      {rows.map((r) => <li key={r.label}><span className="contact-preview-icon">{r.icon}</span><span><small>{r.label}</small>{r.text}</span></li>)}
    </ul>
    {grievance && <div className="contact-preview-box"><strong><FiUserCheck /> Grievance officer</strong><span>{[g?.grievanceOfficerName, g?.grievanceOfficerEmail, g?.grievanceOfficerPhone].filter(Boolean).join(" · ")}</span></div>}
    {social.length > 0 && <>
      <p style={{ margin: "16px 0 8px", fontWeight: 600 }}>Follow us</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {social.map((l, i) => <a key={i} href={l.url} target="_blank" rel="noopener noreferrer" aria-label={l.label || l.url} title={l.label || l.url} className="contact-preview-social">{logo(l)}</a>)}
      </div>
    </>}
    {(g?.companyName || g?.companyGstin) && <p className="modal-copy" style={{ marginTop: 14, fontSize: 12 }}>{[g.companyName, g.companyGstin && `GSTIN ${g.companyGstin}`].filter(Boolean).join(" · ")}</p>}
    {v?.showMap && v.address && <p className="modal-copy" style={{ marginTop: 12 }}><FiMapPin /> A map with &ldquo;Get directions&rdquo; is shown under the form.</p>}
    {site && <div className="contact-preview-where">
      <strong>Also shown</strong>
      <span>Footer: email & phone {footer?.showContact === false ? <Tag>off</Tag> : <Tag color="green">on</Tag>} social links {footer?.showSocial === false ? <Tag>off</Tag> : <Tag color="green">on</Tag>}</span>
      <span>Change these in <Link to="/site?tab=footer">Website → Footer</Link>; grievance officer and company in <Link to="/site">Website → Store details</Link>.</span>
    </div>}
  </aside>;
}

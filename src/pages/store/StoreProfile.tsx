import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Descriptions, Form, Input, Select, Skeleton, Space, Switch, Tag, message } from "../../ui";
import { apiPut } from "../../api/auth";
import { SellerKycPanel } from "../../components/KycPanels";
import dayjs, { type Dayjs } from "dayjs";
import { sellerToolsApi } from "../../api/commerce";
import { FiCalendar, FiCreditCard, FiExternalLink, FiFileText, FiLayout, FiShield, FiTruck } from "react-icons/fi";
import { vendorPortalApi, dateLabel, type BankAccountInput, type VendorDetail } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import StoreForm from "../../components/StoreForm";
import { useCan } from "../../components/roles";
import { MfaNotice, PageHero, StatusTag } from "../../components/ui";
import type { RootState } from "../../types/auth";

const STOREFRONT = (import.meta.env.VITE_STOREFRONT_URL || "").replace(/\/+$/, "");
const KYC: Record<NonNullable<VendorDetail["kycStatus"]>, { label: string; tone: "ok" | "warn" | "bad" }> = {
  verified: { label: "Verified", tone: "ok" }, pending: { label: "Being checked", tone: "warn" }, rejected: { label: "Rejected: upload again", tone: "bad" }, not_submitted: { label: "Not submitted", tone: "warn" },
};

export default function StoreProfile() {
  const canPayout = useCan("store.payouts");
  const client = useQueryClient();
  const store = useQuery({ queryKey: ["my-store"], queryFn: vendorPortalApi.myApplication });
  const save = useMutation({ mutationFn: vendorPortalApi.updateStore, onSuccess: (v) => { client.setQueryData(["my-store"], v); message.success("Store updated. Shoppers see it within a minute."); }, onError: (e) => message.error(getAuthError(e)) });
  const v = store.data;
  const refresh = () => client.invalidateQueries({ queryKey: ["my-store"] });
  const shopUrl = v?.slug && STOREFRONT ? `${STOREFRONT}/store/${v.slug}` : null;
  const onHoliday = Boolean(v?.holidayUntil && new Date(v.holidayUntil).getTime() > Date.now());
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <div className="modern-page">
      <PageHero kicker="Seller Hub" title="Store profile" description="How your store appears to shoppers, where couriers pick up, and where we send your earnings.">
        <Space wrap>
          {v && <StatusTag value={v.status} />}
          <Link to="/store/shop"><Button icon={<FiLayout />}>Design my shop page</Button></Link>
          {shopUrl && v?.status === "approved" && <Button icon={<FiExternalLink />} href={shopUrl} target="_blank" rel="noreferrer">View my shop</Button>}
        </Space>
      </PageHero>
      {store.isLoading || !v ? <Skeleton active paragraph={{ rows: 10 }} /> : <>
        {v.status !== "approved" && <Alert className="page-alert" type={v.status === "pending" ? "info" : "error"} showIcon
          message={v.status === "pending" ? "Your store is waiting for approval" : v.status === "rejected" ? "Your application was not approved" : "Your store is suspended"}
          description={<span>{v.statusReason || (v.status === "pending" ? "You can complete your profile, bank account and KYC meanwhile: approval is quicker when they're done." : "Contact the marketplace for details.")}{v.status === "suspended" && <> <Link to="/requests?new=suspension_appeal">Appeal this decision</Link></>}</span>} />}
        <section className="site-overview profile-overview" aria-label="Store status">
          <Card icon={<FiShield />} label="Store" value={{ approved: "Live", pending: "Waiting for approval", rejected: "Not approved", suspended: "Suspended" }[v.status]} hint={v.approvedAt ? `Live since ${dateLabel(v.approvedAt)}` : `Applied ${dateLabel(v.createdAt)}`} tone={v.status === "approved" ? "ok" : v.status === "pending" ? "warn" : "bad"} onClick={() => jump("details")} />
          {canPayout && <Card icon={<FiFileText />} label="KYC" value={KYC[v.kycStatus ?? "not_submitted"].label} hint="PAN, GST and address proof" tone={KYC[v.kycStatus ?? "not_submitted"].tone} onClick={() => jump("kyc")} />}
          {canPayout && <Card icon={<FiCreditCard />} label="Bank account" value={v.bankAccountLast4 ? `•••• ${v.bankAccountLast4}` : "Not added"} hint={v.bankAccountLast4 ? `Changed ${dateLabel(v.bankAccountUpdatedAt ?? v.updatedAt)}` : "Needed to receive payouts"} tone={v.bankAccountLast4 ? "ok" : "bad"} onClick={() => jump("bank")} />}
          <Card icon={<FiTruck />} label="Local delivery" value={v.localDeliveryEnabled ? `${v.localPincodes?.length ?? 0} pincodes` : "Courier only"} hint={v.localDeliveryEnabled ? "You deliver nearby orders" : "All orders go by courier"} onClick={() => jump("local")} />
          <Card icon={<FiCalendar />} label="Orders" value={onHoliday ? "Paused (holiday)" : "Open"} hint={onHoliday ? `Back ${dateLabel(v.holidayUntil!)}` : "Shoppers can buy now"} tone={onHoliday ? "warn" : "ok"} onClick={() => jump("holiday")} />
        </section>
        <div className="dashboard-grid">
          <article className="panel" id="details">
            <div className="panel-heading"><div><span>Public details</span><h3>Store information</h3></div>{shopUrl && v.status === "approved" && <a href={shopUrl} target="_blank" rel="noreferrer">View in shop <FiExternalLink /></a>}</div>
            <StoreForm initial={v} locked={v.status === "approved"} submitText="Save changes" loading={save.isPending} onSubmit={(data) => save.mutate(data)} />
            {(v.gstin || v.courierPickupLocation) && <Descriptions size="small" column={1} style={{ marginTop: 16 }} items={[
              ...(v.gstin ? [{ label: "GSTIN", children: <span className="mono">{v.gstin}</span> }] : []),
              ...(v.courierPickupLocation ? [{ label: "Courier pickup location", children: v.courierPickupLocation }] : []),
            ]} />}
            <p className="modal-copy" style={{ marginBottom: 0 }}>GSTIN or courier pickup location wrong? <Link to="/requests?new=profile_change">Request a change</Link>.</p>
          </article>
          <div style={{ display: "grid", gap: 17, alignContent: "start" }}>
            {canPayout ? <BankCard v={v} onSaved={(nv) => client.setQueryData(["my-store"], nv)} /> : <Alert type="info" showIcon message="Bank account, KYC and payouts are managed by the store owner." />}
            {canPayout && <article className="panel" id="kyc">
              <div className="panel-heading"><div><span>Verification</span><h3>KYC documents</h3></div><Tag color={{ ok: "green", warn: "orange", bad: "red" }[KYC[v.kycStatus ?? "not_submitted"].tone]}>{KYC[v.kycStatus ?? "not_submitted"].label}</Tag></div>
              <SellerKycPanel />
            </article>}
            <LocalDeliveryCard key={`${v.localDeliveryEnabled}:${(v.localPincodes ?? []).join(",")}`} enabled={Boolean(v.localDeliveryEnabled)} pincodes={v.localPincodes ?? []} onSaved={refresh} />
            <HolidayCard until={v.holidayUntil ?? null} message={v.holidayMessage ?? null} onSaved={refresh} />
            <article className="panel">
              <div className="panel-heading"><div><span>Agreement</span><h3>Commission</h3></div></div>
              <p className="modal-copy" style={{ marginBottom: 0 }}>The marketplace earns a commission (or a markup on your price) set per category, per store or per product. Each product&apos;s editor shows exactly what you receive; past orders keep the rate they were placed with. Want a different rate? <Link to="/requests?new=commission_revision">Ask for a revision</Link>.</p>
            </article>
          </div>
        </div>
      </>}
    </div>
  );
}

function Card({ icon, label, value, hint, tone, onClick }: { icon: ReactNode; label: string; value: ReactNode; hint: string; tone?: "ok" | "warn" | "bad"; onClick: () => void }) {
  return <button type="button" className={`site-card ${tone ?? ""}`} onClick={onClick}><span className="site-card-icon">{icon}</span><span><small>{label}</small><strong>{value}</strong><em title={hint}>{hint}</em></span></button>;
}

function BankCard({ v, onSaved }: { v: VendorDetail; onSaved: (v: VendorDetail) => void }) {
  const mfa = useSelector((s: RootState) => s.auth_slice.value.mfaEnabled);
  const [form] = Form.useForm<BankAccountInput & { confirmAccount: string }>(); const [editing, setEditing] = useState(false);
  const bank = useMutation({
    mutationFn: vendorPortalApi.setBankAccount,
    onSuccess: (nv) => { onSaved(nv); form.resetFields(); setEditing(false); message.success("Bank account saved. Payouts pause for 48 hours as a security check."); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const pausedUntil = v.bankAccountUpdatedAt ? dayjs(v.bankAccountUpdatedAt).add(48, "hour") : null;
  const paused = pausedUntil?.isAfter(dayjs());
  return <article className="panel" id="bank">
    <div className="panel-heading"><div><span>Payouts</span><h3>Bank account</h3></div></div>
    <MfaNotice action="add or change your payout bank account" />
    <Descriptions size="small" column={1} items={[
      { label: "Account", children: v.bankAccountLast4 ? <span className="mono">•••• {v.bankAccountLast4}</span> : <Tag color="red">Not added yet</Tag> },
      { label: "Last changed", children: v.bankAccountUpdatedAt ? dateLabel(v.bankAccountUpdatedAt, true) : "—" },
    ]} />
    {paused && <Alert type="warning" showIcon style={{ marginTop: 12 }} message={`Payouts resume ${dateLabel(pausedUntil!.toISOString(), true)}`} description="A 48-hour pause after every bank change protects you if someone else got into your account." />}
    {editing ? (
      <Form form={form} layout="vertical" requiredMark={false} onFinish={({ accountHolderName, accountNumber, ifsc, bankName }) => bank.mutate({ accountHolderName: accountHolderName.trim(), accountNumber: accountNumber.trim(), ifsc: ifsc.trim().toUpperCase(), bankName: bankName.trim() })} style={{ marginTop: 14 }}>
        <Form.Item name="accountHolderName" label="Account holder name" extra="Exactly as on the bank's records: payouts to a different name are returned." rules={[{ required: true, whitespace: true, min: 2, max: 120 }]}><Input autoComplete="off" /></Form.Item>
        <Form.Item name="accountNumber" label="Account number" normalize={(x?: string) => x?.replace(/\s/g, "")} rules={[{ required: true, pattern: /^[0-9]{9,18}$/, message: "9–18 digits" }]}><Input inputMode="numeric" autoComplete="off" /></Form.Item>
        <Form.Item name="confirmAccount" label="Confirm account number" normalize={(x?: string) => x?.replace(/\s/g, "")} dependencies={["accountNumber"]} rules={[{ required: true, message: "Type the account number again" }, ({ getFieldValue }) => ({ validator: async (_, value) => { if (value && value !== getFieldValue("accountNumber")) throw new Error("Account numbers don't match"); } })]}><Input inputMode="numeric" autoComplete="off" onPaste={(e) => { e.preventDefault(); message.info("Type it again to be sure it's right"); }} /></Form.Item>
        <div className="form-grid">
          <Form.Item name="ifsc" label="IFSC" extra="11 characters, on your cheque book or passbook." normalize={(x: string) => x?.toUpperCase().replace(/\s/g, "")} rules={[{ required: true, pattern: /^[A-Z]{4}0[A-Z0-9]{6}$/, message: "e.g. HDFC0001234" }]}><Input maxLength={11} className="mono" /></Form.Item>
          <Form.Item name="bankName" label="Bank" rules={[{ required: true, whitespace: true, min: 2, max: 120 }]}><Input placeholder="e.g. HDFC Bank" /></Form.Item>
        </div>
        <Alert type="info" showIcon message="For your security, payouts are paused for 48 hours after the bank account changes." style={{ marginBottom: 14 }} />
        <Space><Button type="primary" htmlType="submit" loading={bank.isPending}>Save bank account</Button><Button onClick={() => { form.resetFields(); setEditing(false); }}>Cancel</Button></Space>
      </Form>
    ) : <Button style={{ marginTop: 14 }} disabled={!mfa} onClick={() => setEditing(true)}>{v.bankAccountLast4 ? "Change bank account" : "Add bank account"}</Button>}
  </article>;
}

const HOLIDAY_PRESETS = [{ label: "3 days", days: 3 }, { label: "1 week", days: 7 }, { label: "2 weeks", days: 14 }];

/** Holiday mode: listings stay visible (search ranking is kept) but nobody can buy until the store reopens. */
function HolidayCard({ until, message: note, onSaved }: { until: string | null; message: string | null; onSaved: () => void }) {
  const active = Boolean(until && new Date(until).getTime() > Date.now());
  const [date, setDate] = useState<Dayjs | null>(null); const [text, setText] = useState("");
  const [extending, setExtending] = useState(false);
  const save = useMutation({
    mutationFn: (on: boolean) => sellerToolsApi.setHoliday(on ? date!.endOf("day").toISOString() : null, on ? text.trim() || undefined : undefined),
    onSuccess: (_, on) => { message.success(on ? (active ? "Holiday updated" : "Holiday mode on: orders are paused") : "Welcome back! Your store is open"); setDate(null); setText(""); setExtending(false); onSaved(); },
    onError: (e) => message.error(getAuthError(e)),
  });
  const startEdit = () => { setExtending(true); setDate(until ? dayjs(until) : null); setText(note ?? ""); };
  const picker = <Space orientation="vertical" style={{ width: "100%" }}>
    <Space wrap>{HOLIDAY_PRESETS.map((p) => <Button key={p.days} size="small" onClick={() => setDate(dayjs().add(p.days, "day"))}>{p.label}</Button>)}</Space>
    <DatePicker value={date} onChange={setDate} placeholder="Back on" style={{ width: "100%" }} disabledDate={(d) => d.isBefore(dayjs(), "day") || d.isAfter(dayjs().add(90, "day"))} />
    <Input maxLength={200} showCount value={text} onChange={(e) => setText(e.target.value)} placeholder="Message for shoppers (optional), e.g. Back after Diwali!" />
    {date && <small className="modal-copy">Orders pause now and reopen automatically after {date.format("D MMM YYYY")} ({Math.max(1, date.endOf("day").diff(dayjs(), "day") + 1)} days). Open orders still need to be shipped.</small>}
  </Space>;
  return <article className="panel" id="holiday">
    <div className="panel-heading"><div><span>Availability</span><h3>Holiday mode</h3></div>{active ? <Tag color="orange">On</Tag> : <Tag color="green">Open</Tag>}</div>
    {active ? <Space orientation="vertical" style={{ width: "100%" }}>
      <Alert type="warning" showIcon message={`Your store is on holiday until ${dateLabel(until!)}`} description={note || "Shoppers can see your products but can't order them."} />
      {extending ? <>{picker}<Space><Button type="primary" disabled={!date} loading={save.isPending} onClick={() => save.mutate(true)}>Save</Button><Button onClick={() => setExtending(false)}>Cancel</Button></Space></>
        : <Space wrap><Button type="primary" loading={save.isPending} onClick={() => save.mutate(false)}>Reopen store now</Button><Button onClick={startEdit}>Change dates or message</Button></Space>}
    </Space> : <Space orientation="vertical" style={{ width: "100%" }}>
      <p className="modal-copy" style={{ margin: 0 }}>Going away? Pause orders without hiding your products (up to 90 days). Your store reopens automatically.</p>
      {picker}
      <Button disabled={!date} loading={save.isPending} onClick={() => save.mutate(true)}>Start holiday mode</Button>
    </Space>}
  </article>;
}

/** Pincodes the seller delivers to themselves: needed to sell local-only products (fresh food, ice). */
function LocalDeliveryCard({ enabled, pincodes, onSaved }: { enabled: boolean; pincodes: string[]; onSaved: () => void }) {
  const [on, setOn] = useState(enabled); const [codes, setCodes] = useState<string[]>(pincodes);
  const bad = codes.filter((c) => !/^[1-9]\d{5}$/.test(c));
  const dirty = on !== enabled || [...codes].sort().join() !== [...pincodes].sort().join();
  const save = useMutation({
    mutationFn: () => apiPut<unknown>("/vendor/store/local-delivery", { enabled: on, pincodes: codes.filter((c) => /^[1-9]\d{5}$/.test(c)) }),
    onSuccess: () => { message.success(on ? `Local delivery saved: ${codes.length} pincode${codes.length === 1 ? "" : "s"}` : "Local delivery turned off"); onSaved(); }, onError: (e) => message.error(getAuthError(e)),
  });
  return <article className="panel" id="local">
    <div className="panel-heading"><div><span>Delivery</span><h3>Local delivery</h3></div>{enabled && <Tag color="blue">{pincodes.length} pincodes</Tag>}</div>
    <p className="modal-copy">Deliver yourself (or with a marketplace rider) to nearby pincodes. Products marked &ldquo;Local delivery only&rdquo; can only be ordered to these pincodes and skip the courier.</p>
    <Space orientation="vertical" style={{ width: "100%" }}>
      <Space><Switch checked={on} onChange={setOn} aria-label="I deliver locally" /><span>{on ? "I deliver locally" : "Courier only"}</span></Space>
      {on && <Select mode="tags" style={{ width: "100%" }} value={codes} onChange={(v: string[]) => setCodes([...new Set(v.flatMap((x) => x.split(/[\s,;]+/)).map((x) => x.trim()).filter(Boolean))].slice(0, 300))} tokenSeparators={[",", " ", ";"]} placeholder="Type or paste pincodes, e.g. 682001, 682002" status={bad.length ? "error" : undefined} aria-label="Pincodes you deliver to" />}
      {on && <small className="modal-copy">{codes.length} of 300 pincodes. Paste a list separated by commas or spaces.</small>}
      {bad.length > 0 && <small className="field-error">Not a 6-digit pincode: {bad.slice(0, 5).join(", ")}{bad.length > 5 ? "…" : ""}</small>}
      <Button type={dirty ? "primary" : "default"} disabled={!dirty || (on && !codes.length) || bad.length > 0} loading={save.isPending} onClick={() => save.mutate()}>{dirty ? "Save local delivery" : "Saved"}</Button>
    </Space>
  </article>;
}

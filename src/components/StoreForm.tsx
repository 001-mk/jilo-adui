import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Alert, Button, Form, Input, Select, Space, Tag } from "../ui";
import type { StoreInput, VendorAddress, VendorDetail } from "../api/admin";
import { ImageInput } from "./ui";

const PHONE = /^\+?[0-9]{7,15}$/;

// Indian states and union territories, spelled as previously stored (country-state-city names).
// Kept static: the full world dataset added ~500 kB to this form.
const IN_STATES = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"];
const states = IN_STATES.map((name) => ({ value: name, label: name }));

/**
 * Store details used by the seller application and the seller's store profile. `kyc` adds GSTIN / PAN (application only).
 * `locked`: a live store's name and pickup address change only through an approved request, so they are read-only here.
 */
export default function StoreForm({ initial, kyc, locked, submitText, loading, onSubmit }: { initial?: Partial<VendorDetail> | null; kyc?: boolean; locked?: boolean; submitText: string; loading?: boolean; onSubmit: (data: StoreInput) => void }) {
  const [form] = Form.useForm();
  useEffect(() => {
    if (initial) form.setFieldsValue({ ...initial, address: { country: "IN", ...initial.address }, description: initial.description ?? "", logoUrl: initial.logoUrl ?? null, bannerUrl: initial.bannerUrl ?? null });
    else form.setFieldsValue({ address: { country: "IN" } });
  }, [initial?.id, initial?.updatedAt]);
  // Editing an existing store: an emptied field is sent as null so it is really removed.
  const cleared = initial ? null : undefined;

  const finish = (v: Omit<StoreInput, "storeName" | "address"> & { storeName: string; address: VendorAddress; gstin?: string; pan?: string }) => onSubmit({
    ...(locked ? {} : {
      storeName: v.storeName.trim(),
      address: { line1: v.address.line1.trim(), line2: v.address.line2?.trim() || undefined, city: v.address.city.trim(), state: v.address.state, postalCode: v.address.postalCode.trim(), country: "IN" },
    }),
    description: v.description?.trim() || cleared, contactEmail: v.contactEmail.trim(), contactPhone: v.contactPhone.replace(/[\s-]/g, ""),
    logoUrl: v.logoUrl || cleared, bannerUrl: v.bannerUrl || cleared,
    ...(kyc ? { gstin: v.gstin?.trim().toUpperCase() || undefined, pan: v.pan?.trim().toUpperCase() || undefined } : {}),
  });

  return (
    <Form form={form} layout="vertical" requiredMark={false} onFinish={finish}>
      {locked && <Alert type="info" showIcon style={{ marginBottom: 14 }} message="Store name and pickup address are locked while your store is live"
        description={<span>Couriers, invoices and shoppers rely on them, so the marketplace checks changes first. <Link to="/requests?new=profile_change">Request a change</Link></span>} />}
      <div className="form-grid">
        <Form.Item name="storeName" label={<Space size={4}>Store name{locked && <Tag>locked</Tag>}</Space>} rules={[{ required: true, min: 3, max: 120 }]}><Input placeholder="e.g. Amma's Kitchen" disabled={locked} /></Form.Item>
        <Form.Item name="contactEmail" label="Store email" rules={[{ required: true, type: "email" }]}><Input autoComplete="email" /></Form.Item>
      </div>
      <Form.Item name="description" label="About the store"><Input.TextArea rows={3} maxLength={2000} showCount placeholder="What you sell and what makes it special" /></Form.Item>
      <div className="form-grid">
        <Form.Item name="contactPhone" label="Store phone" extra="Couriers call this number at pickup." rules={[{ required: true, validator: async (_: unknown, v?: string) => { if (!PHONE.test((v ?? "").replace(/[\s-]/g, ""))) throw new Error("7–15 digits, optionally starting with +"); } }]}><Input inputMode="tel" /></Form.Item>
        <Form.Item name={["address", "postalCode"]} label="Pickup pincode" rules={[{ required: true, pattern: /^[1-9]\d{5}$/, message: "6-digit pincode" }]}><Input inputMode="numeric" maxLength={6} disabled={locked} /></Form.Item>
      </div>
      <Form.Item name={["address", "line1"]} label={<Space size={4}>Pickup address{locked && <Tag>locked</Tag>}</Space>} rules={[{ required: true, max: 200 }]}><Input placeholder="Building, street" disabled={locked} /></Form.Item>
      <Form.Item name={["address", "line2"]} label="Area / locality"><Input maxLength={200} disabled={locked} /></Form.Item>
      <div className="form-grid">
        <Form.Item name={["address", "city"]} label="City" rules={[{ required: true, max: 100 }]}><Input disabled={locked} /></Form.Item>
        <Form.Item name={["address", "state"]} label="State" rules={[{ required: true }]}><Select showSearch options={states} disabled={locked} /></Form.Item>
      </div>
      {kyc && (
        <div className="form-grid">
          <Form.Item name="gstin" label="GSTIN (optional)" normalize={(v: string) => v?.toUpperCase()} rules={[{ pattern: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, message: "Enter a valid GSTIN" }]}><Input maxLength={15} /></Form.Item>
          <Form.Item name="pan" label="PAN (optional)" normalize={(v: string) => v?.toUpperCase()} rules={[{ pattern: /^[A-Z]{5}[0-9]{4}[A-Z]$/, message: "Enter a valid PAN" }]} extra="Stored encrypted; only finance admins can view it."><Input maxLength={10} /></Form.Item>
        </div>
      )}
      <div className="form-grid">
        <Form.Item name="logoUrl" label="Logo" extra="Square, at least 400 × 400 px. Shown on your shop and product pages."><ImageInput folder="stores" /></Form.Item>
        <Form.Item name="bannerUrl" label="Cover image" extra="Wide, about 1600 × 400 px. The top of your shop page."><ImageInput folder="stores" /></Form.Item>
      </div>
      <Button type="primary" htmlType="submit" loading={loading}>{submitText}</Button>
    </Form>
  );
}

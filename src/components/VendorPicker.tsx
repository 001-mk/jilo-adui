import { useDeferredValue, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { Select } from "../ui";
import { marketplaceApi } from "../api/marketplace";
import { opsApi } from "../api/admin";

/** Searchable store selector (approved stores by default). */
export default function VendorPicker({ value, onChange, status = "approved", placeholder = "Choose a store", allowClear, style, disabled }: { value?: string | null; onChange?: (id: string | undefined) => void; status?: string; placeholder?: string; allowClear?: boolean; style?: CSSProperties; disabled?: boolean }) {
  const [term, setTerm] = useState(""); const search = useDeferredValue(term);
  const list = useQuery({ queryKey: ["vendor-picker", status, search], queryFn: () => marketplaceApi.vendors({ limit: 20, ...(status ? { status } : {}), ...(search ? { search } : {}) }) });
  // Keep the selected store's name visible even when it is not in the current search results.
  const selected = useQuery({ queryKey: ["vendor", value], queryFn: () => opsApi.vendor(value!), enabled: Boolean(value) && !list.data?.items.some((v) => v.id === value) });
  const options = [...(list.data?.items ?? []).map((v) => ({ value: v.id, label: v.storeName })), ...(selected.data && !list.data?.items.some((v) => v.id === selected.data.id) ? [{ value: selected.data.id, label: selected.data.storeName }] : [])];
  return <Select showSearch filterOption={false} onSearch={setTerm} value={value ?? undefined} onChange={(v) => onChange?.(v)} allowClear={allowClear} disabled={disabled} placeholder={placeholder} loading={list.isFetching} options={options} style={{ minWidth: 220, ...style }} notFoundContent={list.isFetching ? "Searching…" : "No stores found"} />;
}

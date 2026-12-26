import { dateLabel, money, titleCase, type LedgerEntry } from "../api/admin";

/** Columns for vendor ledger tables (seller earnings and admin finance). */
export const ledgerColumns = (withVendor = false) => [
  { title: "Date", width: 170, render: (_: unknown, e: LedgerEntry) => dateLabel(e.createdAt, true) },
  ...(withVendor ? [{ title: "Vendor", render: (_: unknown, e: LedgerEntry) => e.vendor?.storeName ?? e.vendorId.slice(0, 8) }] : []),
  { title: "Type", render: (_: unknown, e: LedgerEntry) => titleCase(e.type) },
  { title: "Note", render: (_: unknown, e: LedgerEntry) => e.note || (e.vendorOrderId ? `Order ${e.vendorOrderId.slice(0, 8).toUpperCase()}` : "—") },
  { title: "Available from", width: 140, render: (_: unknown, e: LedgerEntry) => (new Date(e.availableAt) > new Date() ? dateLabel(e.availableAt) : "Now") },
  { title: "Amount", width: 130, align: "right" as const, render: (_: unknown, e: LedgerEntry) => <strong style={{ color: e.amount < 0 ? "#d4380d" : "#389e0d" }}>{e.amount < 0 ? "−" : "+"}{money(Math.abs(e.amount))}</strong> },
];

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, DatePicker, Descriptions, Empty, Form, Input, InputNumber, Modal, Select, Space, Table, Tag, message } from "../../ui";
import dayjs, { type Dayjs } from "dayjs";
import { useState } from "react";
import { FiPlus, FiTrash2, FiTrendingDown, FiTrendingUp } from "react-icons/fi";
import { apiGet, apiPost, getAuthError } from "../../api/auth";
import { money } from "../../api/admin";
import type { Page } from "../../api/marketplace";
import { toPaise, useCan } from "../../components/roles";
import { QueryView } from "../../components/ui";

export interface Expense { id: string; category: string; description: string; payee: string | null; reference: string | null; amount: number; gstAmount: number; incurredOn: string; createdAt: string }
export interface ProfitAndLoss {
  commission: number; platformDiscounts: number; gatewayFees: number; sellerCompensation: number; penaltiesCollected: number; operatingExpenses: number; advertisingRevenue: number;
  netRevenue: number; contribution: number; netProfit: number; marginPercent: number | null; expenseGst: number;
  expensesByCategory: { category: string; amount: number }[]; categories: Record<string, string>;
}
const expensesApi = {
  pnl: (from: string, to: string) => apiGet<ProfitAndLoss>("/admin/finance/pnl", { from, to }),
  list: (p: Record<string, unknown>) => apiGet<Page<Expense> & { sum: number; categories: Record<string, string> }>("/admin/finance/expenses", p),
  create: (d: Omit<Expense, "id" | "createdAt">) => apiPost<{ id: string }>("/admin/finance/expenses", d),
  remove: (id: string, reason: string) => apiPost<{ ok: true }>(`/admin/finance/expenses/${id}/delete`, { reason }),
};

const MONTH = (): [Dayjs, Dayjs] => [dayjs().startOf("month"), dayjs().endOf("month")];

/** Net profit = commission − platform discounts − gateway fees − seller compensation + penalties − operating expenses. */
export default function ProfitExpenses() {
  const canEdit = useCan("adjustments.manage");
  const qc = useQueryClient();
  const [range, setRange] = useState<[Dayjs, Dayjs]>(MONTH);
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [reason, setReason] = useState("");
  const from = range[0].startOf("day").toISOString();
  const to = range[1].add(1, "day").startOf("day").toISOString();
  const pnl = useQuery({ queryKey: ["pnl", from, to], queryFn: () => expensesApi.pnl(from, to) });
  const list = useQuery({ queryKey: ["expenses", from, to, page], queryFn: () => expensesApi.list({ from, to, page, limit: 20 }), placeholderData: (p) => p });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["pnl"] }); qc.invalidateQueries({ queryKey: ["expenses"] }); };
  const [form] = Form.useForm();
  const create = useMutation({ mutationFn: expensesApi.create, onSuccess: () => { message.success("Expense recorded"); setAdding(false); form.resetFields(); refresh(); }, onError: (e) => message.error(getAuthError(e)) });
  const remove = useMutation({ mutationFn: ({ id, why }: { id: string; why: string }) => expensesApi.remove(id, why), onSuccess: () => { message.success("Expense removed (kept in the audit log)"); setDeleting(null); setReason(""); refresh(); }, onError: (e) => message.error(getAuthError(e)) });
  const cats = pnl.data?.categories ?? list.data?.categories ?? {};
  const p = pnl.data;

  return <div style={{ display: "grid", gap: 16 }}>
    <Space wrap style={{ justifyContent: "space-between", width: "100%" }}>
      <DatePicker.RangePicker allowClear={false} value={range} onChange={(v) => { if (v?.[0] && v[1]) { setRange([v[0], v[1]]); setPage(1); } }}
        presets={[{ label: "This month", value: MONTH() }, { label: "Last month", value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")] }, { label: "This quarter", value: [dayjs().startOf("month").subtract(dayjs().month() % 3, "month"), dayjs()] }, { label: "Last 12 months", value: [dayjs().subtract(12, "month"), dayjs()] }]} />
      {canEdit && <Button type="primary" icon={<FiPlus />} onClick={() => setAdding(true)}>Record expense</Button>}
    </Space>

    <QueryView query={pnl} label="profit and loss">
      {p && <>
        <Alert type={p.netProfit >= 0 ? "success" : "warning"} showIcon icon={p.netProfit >= 0 ? <FiTrendingUp /> : <FiTrendingDown />}
          message={<>Net {p.netProfit >= 0 ? "profit" : "loss"}: <strong>{money(Math.abs(p.netProfit))}</strong>{p.marginPercent !== null && <> · {p.marginPercent}% of commission</>}</>}
          description="Based on packages delivered, payments captured and expenses dated in this period. Seller earnings, GST and TCS/TDS collected for others are not platform income." />
        <Descriptions bordered size="small" column={1} items={[
          { label: "Commission & markup earned", children: money(p.commission) },
          { label: "− Platform-funded discounts", children: money(p.platformDiscounts) },
          { label: "+ Sponsored products (ad spend)", children: money(p.advertisingRevenue) },
          { label: <strong>= Net revenue</strong>, children: <strong>{money(p.netRevenue)}</strong> },
          { label: "− Payment gateway fees (incl. GST)", children: money(p.gatewayFees) },
          { label: "− Seller compensation (returns not their fault)", children: money(p.sellerCompensation) },
          { label: "+ Penalties charged to sellers", children: money(p.penaltiesCollected) },
          { label: <strong>= Contribution</strong>, children: <strong>{money(p.contribution)}</strong> },
          { label: "− Operating expenses (excl. GST)", children: money(p.operatingExpenses) },
          { label: <strong>= Net profit</strong>, children: <strong style={{ color: p.netProfit < 0 ? "#c0392b" : undefined }}>{p.netProfit < 0 ? "−" : ""}{money(Math.abs(p.netProfit))}</strong> },
          { label: "GST on expenses (input credit, not a cost)", children: money(p.expenseGst) },
        ]} />
        {p.expensesByCategory.length > 0 && <Space wrap>{p.expensesByCategory.map((c) => <Tag key={c.category}>{cats[c.category] ?? c.category}: {money(c.amount)}</Tag>)}</Space>}
      </>}
    </QueryView>

    <Table<Expense> rowKey="id" size="small" loading={list.isFetching} dataSource={list.data?.items} scroll={{ x: 760 }}
      locale={{ emptyText: <Empty description="No expenses recorded in this period" /> }}
      pagination={{ current: page, pageSize: 20, total: list.data?.total, onChange: setPage, hideOnSinglePage: true, showSizeChanger: false }}
      columns={[
        { title: "Date", dataIndex: "incurredOn", render: (d: string) => dayjs(d).format("D MMM YYYY") },
        { title: "Category", render: (_, e) => cats[e.category] ?? e.category },
        { title: "Description", render: (_, e) => <><div>{e.description}</div><small className="modal-copy">{[e.payee, e.reference].filter(Boolean).join(" · ")}</small></> },
        { title: "Amount", align: "right", render: (_, e) => <strong>{money(e.amount)}</strong> },
        { title: "GST", align: "right", render: (_, e) => (e.gstAmount ? money(e.gstAmount) : "—") },
        ...(canEdit ? [{ title: "", width: 48, render: (_: unknown, e: Expense) => <Button type="text" danger icon={<FiTrash2 />} aria-label="Remove expense" onClick={() => setDeleting(e)} /> }] : []),
      ]} />

    <Modal open={adding} title="Record an operating expense" okText="Save expense" confirmLoading={create.isPending} onCancel={() => setAdding(false)} onOk={() => form.submit()} destroyOnHidden>
      <Form form={form} layout="vertical" initialValues={{ incurredOn: dayjs(), category: "marketing" }}
        onFinish={(v: { category: string; description: string; payee?: string; reference?: string; amount: number; gstAmount?: number; incurredOn: Dayjs }) =>
          create.mutate({ category: v.category, description: v.description, payee: v.payee || null, reference: v.reference || null, amount: toPaise(v.amount) ?? 0, gstAmount: toPaise(v.gstAmount) ?? 0, incurredOn: v.incurredOn.format("YYYY-MM-DD") })}>
        <Form.Item name="category" label="Category" rules={[{ required: true }]}><Select options={Object.entries(cats).map(([value, label]) => ({ value, label }))} /></Form.Item>
        <Form.Item name="description" label="Description" rules={[{ required: true, min: 3, max: 300 }]}><Input placeholder="e.g. Instagram ads, November" /></Form.Item>
        <Space style={{ width: "100%" }} styles={{ item: { flex: 1 } }}>
          <Form.Item name="amount" label="Amount excl. GST (₹)" rules={[{ required: true }, { type: "number", min: 0.01, message: "Enter an amount" }]}><InputNumber style={{ width: "100%" }} min={0} precision={2} /></Form.Item>
          <Form.Item name="gstAmount" label="GST on invoice (₹)"><InputNumber style={{ width: "100%" }} min={0} precision={2} /></Form.Item>
        </Space>
        <Form.Item name="incurredOn" label="Date" rules={[{ required: true }]}><DatePicker style={{ width: "100%" }} disabledDate={(d) => d.isAfter(dayjs(), "day")} /></Form.Item>
        <Space style={{ width: "100%" }} styles={{ item: { flex: 1 } }}>
          <Form.Item name="payee" label="Paid to"><Input maxLength={120} /></Form.Item>
          <Form.Item name="reference" label="Invoice / reference"><Input maxLength={120} /></Form.Item>
        </Space>
      </Form>
    </Modal>

    <Modal open={Boolean(deleting)} title="Remove this expense?" okText="Remove" okButtonProps={{ danger: true, disabled: reason.trim().length < 3 }} confirmLoading={remove.isPending} onCancel={() => { setDeleting(null); setReason(""); }} onOk={() => deleting && remove.mutate({ id: deleting.id, why: reason.trim() })}>
      <p className="modal-copy">{deleting?.description} · {deleting && money(deleting.amount)}. It is hidden from reports but kept in the audit log.</p>
      <Input.TextArea rows={2} placeholder="Reason (required), e.g. entered twice" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
    </Modal>
  </div>;
}

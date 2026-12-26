import { afterEach, expect, test } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Form, FormStore } from "../src/ui/form";
import { Input, InputNumber, Select, Switch } from "../src/ui/controls";
import { Table } from "../src/ui/table";
import { DatePicker } from "../src/ui/date";
import type { Dayjs } from "dayjs";

afterEach(cleanup);

test("reset clears text, number and switch values in the visible form", async () => {
  const form = new FormStore();
  const view = render(<Form form={form}>
    <Form.Item name="name" label="Name"><Input /></Form.Item>
    <Form.Item name="notes" label="Notes"><Input.TextArea /></Form.Item>
    <Form.Item name="stock" label="Stock"><InputNumber /></Form.Item>
    <Form.Item name="active" valuePropName="checked"><Switch /></Form.Item>
  </Form>);
  const inputs = ["Name", "Notes", "Stock"].map(label => view.getByLabelText(label) as HTMLInputElement);
  await act(async () => {
    inputs.forEach(input => fireEvent.change(input, { target: { value: "12" } }));
    fireEvent.click(view.getByRole("switch"));
  });
  expect(form.getFieldsValue()).toEqual({ name: "12", notes: "12", stock: 12, active: true });
  act(() => form.resetFields());
  expect(inputs.map(input => input.value)).toEqual(["", "", ""]);
  expect(view.getByRole("switch").getAttribute("aria-checked")).toBe("false");
});

test("a filtered table shows the last available page and selects the correct rows", () => {
  const rows = Array.from({ length: 21 }, (_, i) => ({ name: "Product " + i }));
  let selected: typeof rows = [];
  const table = (count: number) => <Table dataSource={rows.slice(0, count)} columns={[{ dataIndex: "name" }]}
    rowSelection={{ onChange: (_, result) => { selected = result; }, getCheckboxProps: row => ({ disabled: row.name === "Product 10" }) }} />;
  const view = render(table(21));
  fireEvent.click(view.getByLabelText("Page 3"));
  view.rerender(table(13));
  expect(view.getByText("Product 12")).toBeTruthy();
  fireEvent.click(view.getByLabelText("Select all rows"));
  expect(selected).toEqual(rows.slice(11, 13));
});

test("controlled date ranges keep the first date until the second is entered", () => {
  let result: [Dayjs | null, Dayjs | null] | null = null;
  const view = render(<DatePicker.RangePicker value={null} onChange={v => { result = v; }} />);
  const start = view.getByLabelText("Start date") as HTMLInputElement;
  fireEvent.change(start, { target: { value: "2026-08-01" } });
  expect(start.value).toBe("2026-08-01");
  expect(result).toBeNull();
  fireEvent.change(view.getByLabelText("End date"), { target: { value: "2026-08-03" } });
  expect(result).toBeTruthy();
});

test("field descriptions link to validation errors and recover after correction", async () => {
  const form = new FormStore();
  const view = render(<Form form={form}>
    <Form.Item name="title" label="Title" help="Displayed on the store" rules={[{ required: true }]}><Input /></Form.Item>
  </Form>);
  const input = view.getByLabelText(/Title/);
  expect(input.getAttribute("aria-describedby")).toBe(view.getByText("Displayed on the store").id);
  await act(async () => { await form.validateFields().catch(() => undefined); });
  expect(input.getAttribute("aria-describedby")).toBe(view.getByRole("alert").id);
  act(() => form.setFieldsValue({ title: "New title" }));
  expect(view.queryByRole("alert")).toBeNull();
  act(() => form.setFieldsValue({ title: undefined }));
  expect((input as HTMLInputElement).value).toBe("");
});

test("selects and date inputs expose validation messages to assistive technology", async () => {
  const form = new FormStore();
  const view = render(<Form form={form}>
    <Form.Item name="category" label="Category" rules={[{ required: true }]}><Select /></Form.Item>
    <Form.Item name="brand" label="Brand" rules={[{ required: true }]}><Select showSearch /></Form.Item>
    <Form.Item name="period" label="Period" rules={[{ required: true }]}><DatePicker.RangePicker /></Form.Item>
  </Form>);
  await act(async () => { await form.validateFields().catch(() => undefined); });
  for (const input of [...view.getAllByRole("combobox"), view.getByLabelText("Start date"), view.getByLabelText("End date")]) {
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const description = document.getElementById(input.getAttribute("aria-describedby") ?? "");
    expect(description?.getAttribute("role")).toBe("alert");
  }
});

test("a local table keeps the page size selector available when all rows fit", () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ key: i, name: "Item " + i }));
  const view = render(<Table dataSource={rows} columns={[{ dataIndex: "name" }]} pagination={{ showSizeChanger: true }} />);
  const size = view.getByLabelText("Rows per page");
  fireEvent.change(size, { target: { value: "20" } });
  expect(view.getByText("Item 11")).toBeTruthy();
  fireEvent.change(view.getByLabelText("Rows per page"), { target: { value: "10" } });
  expect(view.queryByText("Item 11")).toBeNull();
});

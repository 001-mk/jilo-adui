import { expect, test } from "bun:test";
import { FormStore } from "../src/ui/form";

test("a delayed validation cannot submit or overwrite a newer edit", async () => {
  const form = new FormStore();
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  form.register({ path: ["sku"], deps: [], label: "SKU", rules: () => [{
    validator: async (_, value) => {
      if (value === "old") { await pending; throw new Error("Old error"); }
    },
  }] });
  form.setFieldValue("sku", "old");
  const first = form.validateFields().catch(error => error);
  form.change(["sku"], "new");
  expect(await form.validateFields()).toEqual({ sku: "new" });
  finish();
  expect((await first).outOfDate).toBe(true);
  expect(form.getFieldError("sku")).toEqual([]);
});

test("resetting a group clears nested errors and touched state", async () => {
  const form = new FormStore();
  const path = ["product", "name"];
  form.register({ path, deps: [], label: "Name", rules: () => [{ required: true }] });
  form.change(path, "");
  await form.validateFields().catch(() => undefined);
  expect(form.getFieldError(path)).toHaveLength(1);
  form.resetFields(["product"]);
  expect(form.isFieldTouched(path)).toBe(false);
  expect(form.getFieldError(path)).toEqual([]);
});

test("only the latest overlapping validation can authorize a save", async () => {
  const form = new FormStore();
  form.register({ path: ["name"], deps: [], label: "Name", rules: () => [{ required: true }] });
  form.setFieldValue("name", "Mango");
  const first = form.validateFields().catch(error => error);
  const second = form.validateFields();
  expect((await first).outOfDate).toBe(true);
  expect(await second).toEqual({ name: "Mango" });
});

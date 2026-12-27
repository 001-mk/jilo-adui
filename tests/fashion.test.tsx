import { afterEach, expect, spyOn, test } from "bun:test";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { authClient } from "../src/api/auth";
import { ImageInput } from "../src/components/ui";
import { Form, FormStore } from "../src/ui/form";
import { FashionDetails } from "../src/pages/products/FashionDetails";
import { emptyFashion, fashionIssue, fashionSpecs, garmentSizes, readFashion, type Fashion } from "../src/pages/products/fashion";

afterEach(cleanup);

const shirt: Fashion = {
  garment: "Shirt", model: "Unisex", fabric: "Cotton", gsm: 180, fit: "Regular",
  photos: { a: "Front", b: "Back", c: "Fabric" },
  sizes: { M: { Chest: 100, Length: 68.5 }, L: { Chest: 105, Length: 72 } },
};

test("photo roles follow URLs and measurements follow sizes across catalog edits", () => {
  const images = ["b", "c", "a"];
  const specs = fashionSpecs(shirt, images, ["L", "M"]);
  expect(specs.fashion_views).toBe("Back, Fabric, Front");
  const loaded = readFashion(specs, images);
  expect(loaded.photos).toEqual(shirt.photos);
  expect(loaded.sizes).toEqual(shirt.sizes);
  expect(fashionIssue(loaded, images, ["L", "M"])).toBeUndefined();
  expect(fashionIssue(loaded, ["a", "c"], ["M"])).toContain("back");
  expect(fashionIssue(loaded, images, ["XL"])).toContain("XL");
  expect(fashionSpecs(loaded, ["a", "b"], ["M"])).not.toHaveProperty("fashion_cm_2");
});

test("only enabled garments require views and size-specific dimensions", () => {
  expect(fashionIssue(emptyFashion(), [], [])).toBeUndefined();
  expect(fashionSpecs(emptyFashion(), [], [])).toEqual({});
  expect(garmentSizes([{ attributes: { Size: "L" } }, { attributes: { size: "L" } }, { isActive: false, attributes: { Size: "XL" } }])).toEqual(["L"]);
  expect(garmentSizes([{}])).toEqual(["One size"]);
  const jeans = { ...shirt, garment: "Jeans" };
  expect(fashionIssue(jeans, ["a", "b"], ["M"])).toContain("waist");
  expect(() => fashionSpecs({ ...jeans, sizes: { M: { Waist: -5 } } }, [], ["M"])).toThrow();
  expect(fashionSpecs({ ...jeans, sizes: { M: { Waist: 88, Chest: 100, Length: 90 } } }, [], ["M"]).fashion_cm_1).toBe("M — Waist 88, Length 90");
});

test("the editor updates readiness as a seller changes gallery and variant options", async () => {
  const form = new FormStore();
  const view = render(<Form form={form} initialValues={{ fashion: shirt, images: ["a", "b"], variants: [{ attributes: { Size: "M" } }] }}>
    <Form.Item name="fashion" noStyle><FashionDetails /></Form.Item>
  </Form>);
  expect(view.getByRole("status").textContent).toContain("ready");
  act(() => form.setFieldValue("images", ["a"]));
  expect(view.getByRole("status").textContent).toContain("back");
  act(() => form.setFieldsValue({ images: ["a", "b"], variants: [{ attributes: { Size: "XL" } }] }));
  expect(view.getByLabelText("XL Chest")).toBeTruthy();
  expect(view.getByRole("status").textContent).toContain("XL");
  await act(async () => { fireEvent.click(view.getByRole("switch")); });
  expect(form.getFieldValue("fashion").garment).toBe("");
});

test("batch uploads preserve the cover and all selected photos in order", async () => {
  const post = spyOn(authClient, "post").mockResolvedValueOnce({ data: { url: "front" } }).mockResolvedValueOnce({ data: { url: "back" } });
  try {
    const updates: unknown[] = [];
    const busy: boolean[] = [];
    const view = render(<ImageInput folder="products" value={["cover"]} multiple onBusy={v => busy.push(v)} onChange={v => updates.push(v)} />);
    const files = ["front", "back"].map(name => new File(["image"], name + ".jpg", { type: "image/jpeg" }));
    fireEvent.change(view.container.querySelector("input")!, { target: { files } });
    await waitFor(() => expect(updates).toEqual([["cover", "front", "back"]]));
    expect(busy).toEqual([true, false]);
  } finally { post.mockRestore(); }
});

test("dragging uploads and moving the cover keep the same photo URLs", async () => {
  const post = spyOn(authClient, "post").mockResolvedValueOnce({ data: { url: "new-photo" } });
  try {
    const form = new FormStore();
    const view = render(<Form form={form} initialValues={{ images: ["original"] }}>
      <Form.Item name="images"><ImageInput folder="products" multiple /></Form.Item>
    </Form>);
    const file = new File(["image"], "photo.webp", { type: "image/webp" });
    fireEvent.drop(view.getByText("Drop photos or browse"), { dataTransfer: { files: [file] } });
    await waitFor(() => expect(form.getFieldValue("images")).toEqual(["original", "new-photo"]));
    await act(async () => { fireEvent.click(view.getByLabelText("Move photo 2 earlier")); });
    expect(form.getFieldValue("images")).toEqual(["new-photo", "original"]);
    const cards = view.container.querySelectorAll(".gallery-item");
    const dataTransfer = new DataTransfer();
    await act(async () => {
      fireEvent.dragStart(cards[0], { dataTransfer });
      fireEvent.dragOver(cards[1], { dataTransfer });
      fireEvent.drop(cards[1], { dataTransfer });
    });
    expect(form.getFieldValue("images")).toEqual(["original", "new-photo"]);
  } finally { post.mockRestore(); }
});

test("dragging front onto back swaps the two views without duplicate roles", async () => {
  const form = new FormStore();
  const view = render(<Form form={form} initialValues={{ fashion: shirt, images: ["a", "b"] }}>
    <Form.Item name="fashion" noStyle><FashionDetails /></Form.Item>
  </Form>);
  const dataTransfer = new DataTransfer();
  await act(async () => {
    fireEvent.dragStart(view.getByAltText("Gallery photo 1"), { dataTransfer });
    fireEvent.drop(view.getByText("Back · Photo 2"), { dataTransfer });
  });
  expect(form.getFieldValue("fashion").photos).toEqual({ a: "Back", b: "Front", c: "Fabric" });
});

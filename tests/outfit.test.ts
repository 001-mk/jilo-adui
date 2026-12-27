import { expect, test } from "bun:test";
import type { Product } from "../src/api/admin";
import { placeProduct, suggestedGarment } from "../src/pages/products/studio/outfit";

const pants = { id: "1", name: "Black jeans", images: [{ url: "denim" }] } as Product;
const tee = { id: "2", name: "T-shirt", images: [{ url: "back" }, { url: "front" }],
  specs: { fashion_garment: "Shirt", fashion_views: "Back, Front", fashion_sleeve: "Long" } } as unknown as Product;

test("saved garment and front/back assignments take precedence over name and cover", () => {
  expect(suggestedGarment(tee)).toBe("Shirt");
  expect(suggestedGarment(pants)).toBe("Jeans");
  const outfit = placeProduct(placeProduct({}, tee, "Shirt"), pants, "Jeans");
  expect(outfit.top).toMatchObject({ front: "front", back: "back", sleeve: "Long" });
  expect(outfit.bottom?.front).toBe("denim");
  const changed = placeProduct(outfit, tee, "Trousers");
  expect(changed.top).toBeUndefined();
  expect(changed.bottom?.product.id).toBe("2");
  expect(outfit.bottom?.product.id).toBe("1");
});

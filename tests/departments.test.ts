import { expect, test } from "bun:test";
import { departmentName, departments, isService, products, services } from "../src/config/departments";
import { reviewChecks } from "../src/pages/products/productHelpers";
import type { Product } from "../src/api/admin";

test("departments have distinct keys and unmarked listings remain products", () => {
  expect(new Set(departments.map(d => d.value)).size).toBe(departments.length);
  expect(products.every(d => !isService(d.value))).toBe(true);
  expect(services.every(d => isService(d.value))).toBe(true);
  expect(isService()).toBe(false);
  expect(departmentName("electronics-repair")).toBe("Electronics repair");
});

test("moderators check service coverage and samples without inventory warnings", () => {
  const listing = { specs: { market_department: "painting", service_area: "Kochi" }, images: [{ url: "/sample.jpg" }], description: "Interior painting" } as unknown as Product;
  expect(reviewChecks(listing).every(check => check.ok)).toBe(true);
  expect(reviewChecks({ ...listing, specs: { market_department: "painting" } }).filter(check => !check.ok).map(check => check.label)).toEqual(["Area served"]);
});

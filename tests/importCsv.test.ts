import { expect, test } from "bun:test";
import { gstRate, parseCsv, rupeesToPaise, wholeNumber } from "../src/pages/store/importCsv";
import { safeCell } from "../src/helper/csv";

test("CSV preserves quoted commas, escaped quotes and line breaks", () => {
  const csv = '\uFEFFSKU, Short Description ,price\r\nA1,"Fresh ""fruit""\r\nbox","1,299.50"\r\n';
  expect(parseCsv(csv)).toEqual([{ sku: "A1", short_description: 'Fresh "fruit"\r\nbox', price: "1,299.50" }]);
});

test("exported hyphenated SKUs round trip", () => {
  expect(parseCsv("sku,stock\n" + safeCell("-M") + ",1")[0].sku).toBe("-M");
});

test("rejects ambiguous, empty and malformed uploads", () => {
  for (const csv of ["", "sku", "stock\n1", "sku,SKU\na,b", "sku,price\na,1,299", 'sku,name\na,"fruit', "sku\na\nA", "sku,stock\na"]) {
    expect(() => parseCsv(csv)).toThrow();
  }
});

test("prices preserve paise and distinguish blank cells from zero", () => {
  expect(rupeesToPaise("₹ 1,23,456.78")).toBe(12345678);
  expect(rupeesToPaise("123,456.7")).toBe(12345670);
  expect(rupeesToPaise("0")).toBe(0);
  expect(rupeesToPaise("")).toBeUndefined();
  for (const value of ["₹", "1,2", "2.009", "-1", "100000000.01", "2e4"]) expect(rupeesToPaise(value)).toBeNull();
});

test("inventory, weight and GST follow catalog limits", () => {
  expect(wholeNumber("", 0, 1_000_000, "Stock")).toBeUndefined();
  expect(wholeNumber("0", 0, 1_000_000, "Stock")).toBe(0);
  for (const n of ["abc", "2.5", "-1", "1000001", "1e2"]) expect(() => wholeNumber(n, 0, 1_000_000, "Stock")).toThrow();
  expect(() => wholeNumber("0", 1, 100_000, "Weight")).toThrow();
  expect(gstRate("12.50", 2)).toBe(12.5);
  for (const n of ["101", "NaN", "5.001"]) expect(() => gstRate(n, 2)).toThrow();
});

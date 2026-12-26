import { expect, test } from "bun:test";
import { normalizeUser, requiresSignIn } from "../src/api/auth";
import { canAccess } from "../src/config/permissions";
import { isPortalKey } from "../src/config/portals";
import { isChunkError, reserveReload } from "../src/pages/system/reload";

test("only known portal names are accepted", () => {
  expect(isPortalKey("vendor")).toBe(true);
  expect(isPortalKey("constructor")).toBe(false);
  expect(isPortalKey("unknown")).toBe(false);
});

test("role and permission must both allow the requested page", () => {
  expect(canAccess("vendor", "/store/bulk", ["store.products"])).toBe(true);
  expect(canAccess("vendor", "/store/bulk")).toBe(false);
  expect(canAccess("admin", "/store/bulk", ["store.products"])).toBe(false);
  expect(canAccess("admin", "/users/123", ["customers.view"])).toBe(true);
  expect(canAccess("admin", "/users-other", ["customers.view"])).toBe(false);
});

test("temporary failures preserve the session", () => {
  expect(requiresSignIn(new Error("Network Error"))).toBe(false);
  for (const status of [429, 500, 503]) expect(requiresSignIn({ response: { status } })).toBe(false);
  for (const status of [401, 403]) expect(requiresSignIn({ response: { status } })).toBe(true);
  const check = () => normalizeUser({ id: "1", email: "buyer@example.com", role: "customer" });
  expect(check).toThrow();
  try { check(); } catch (error) { expect(requiresSignIn(error)).toBe(true); }
});

test("ordinary network failures do not trigger a deployment reload", () => {
  expect(isChunkError(new Error("Failed to fetch"))).toBe(false);
  expect(isChunkError(new Error("Failed to fetch dynamically imported module"))).toBe(true);
});

test("automatic reload requires storage and runs only once within the cooldown", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  try {
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, get() { throw new Error("blocked"); } });
    expect(reserveReload()).toBe(false);
    let saved: string | null = null;
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
      getItem: () => saved, setItem: (_key: string, value: string) => { saved = value; },
    } });
    expect(reserveReload()).toBe(true);
    expect(reserveReload()).toBe(false);
  } finally {
    if (previous) Object.defineProperty(globalThis, "sessionStorage", previous);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  }
});

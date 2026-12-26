import { useSyncExternalStore } from "react";

/** The user's choice; "system" follows the device setting. */
export type ThemeChoice = "light" | "dark" | "system";
const KEY = "mogo-admin-theme";
const media = typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
const listeners = new Set<() => void>();

const readChoice = (): ThemeChoice => {
  try { const v = localStorage.getItem(KEY); return v === "light" || v === "dark" ? v : "system"; } catch { return "system"; }
};
const resolve = (c: ThemeChoice): "light" | "dark" => (c === "system" ? (media?.matches ? "dark" : "light") : c);

/** Sets data-theme on <html>; the CSS tokens (ui.css) do the rest. public/theme-init.js does the same before first paint. */
function apply() {
  document.documentElement.setAttribute("data-theme", resolve(readChoice()));
  listeners.forEach((l) => l());
}
media?.addEventListener("change", () => { if (readChoice() === "system") apply(); });
// Another tab changed the theme.
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === KEY) apply(); });

export function setTheme(choice: ThemeChoice) {
  try { if (choice === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, choice); } catch { /* private mode */ }
  apply();
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => `${readChoice()}:${document.documentElement.getAttribute("data-theme") ?? "light"}`;

/** Current choice and the theme actually shown. */
export function useTheme(): { choice: ThemeChoice; resolved: "light" | "dark"; setTheme: (c: ThemeChoice) => void } {
  const [choice, resolved] = useSyncExternalStore(subscribe, snapshot).split(":") as [ThemeChoice, "light" | "dark"];
  return { choice, resolved, setTheme };
}

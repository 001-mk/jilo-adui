/** Small helpers shared by the UI kit. */
import type { CSSProperties } from "react";
export type Size = "small" | "middle" | "large";

export const cx = (...parts: unknown[]) => parts.filter((p) => typeof p === "string" && p).join(" ");

/** antd-style preset colour names mapped to [text, background, border]. Anything else is used as a CSS colour. */
const PRESETS: Record<string, [string, string, string]> = {
  default: ["#475467", "#f2f4f7", "#e4e7ec"],
  success: ["#067647", "#ecfdf3", "#abefc6"], green: ["#067647", "#ecfdf3", "#abefc6"], lime: ["#4f7a0a", "#f3fee7", "#d0f8ab"],
  error: ["#b42318", "#fef3f2", "#fecdca"], red: ["#b42318", "#fef3f2", "#fecdca"], volcano: ["#c4320a", "#fff4ed", "#fdcab0"], magenta: ["#c11574", "#fdf2fa", "#fcceee"],
  warning: ["#b54708", "#fffaeb", "#fedf89"], orange: ["#b93815", "#fff6ed", "#fddcab"], gold: ["#a15c07", "#fefbe8", "#fde68a"],
  processing: ["#175cd3", "#eff8ff", "#b2ddff"], blue: ["#175cd3", "#eff8ff", "#b2ddff"], geekblue: ["#3538cd", "#eef4ff", "#c7d7fe"],
  cyan: ["#0e7090", "#ecfdff", "#a5f0fc"], purple: ["#6927da", "#f4f3ff", "#d9d6fe"],
};

export const toneStyle = (color?: string): CSSProperties | undefined => {
  if (!color) return undefined;
  if (color === "default") return { color: "var(--ui-text-2)", background: "var(--ui-bg-muted)", borderColor: "var(--ui-border)" };
  const p = PRESETS[color];
  // Mixed with the theme's surface and text colours, so tags read well in light and dark themes.
  if (p) return { color: `color-mix(in srgb, ${p[0]} 78%, var(--ui-text))`, background: `color-mix(in srgb, ${p[0]} 10%, var(--ui-bg))`, borderColor: `color-mix(in srgb, ${p[0]} 30%, var(--ui-bg))` };
  return { color: "#fff", background: color, borderColor: color };
};

export type Key = string | number;

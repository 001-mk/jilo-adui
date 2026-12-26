import type { ReactNode } from "react";
import { portalCssVars, type Portal } from "../config/portals";

/** Applies a portal's colours through CSS variables (the UI kit reads --ui-accent). */
export default function PortalTheme({ portal, children }: { portal: Portal; children: ReactNode }) {
  return <div data-portal={portal.key} style={portalCssVars(portal)}>{children}</div>;
}

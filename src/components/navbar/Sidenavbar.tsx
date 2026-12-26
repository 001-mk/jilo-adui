import { usePermissions } from "../roles";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { NavLink } from "react-router-dom";
import { Tooltip } from "../../ui";
import { FiChevronDown, FiChevronsLeft, FiChevronsRight, FiExternalLink } from "react-icons/fi";
import type { UserRole } from "../../types/auth";
import { APP_INITIAL, APP_NAME } from "../../config/app";
import { navFor } from "../../config/navigation";
import { portalForRole } from "../../config/portals";
import { PROJECT } from "../../config/project";
import { health } from "../../api/admin";
import { useNavCounts } from "./useNavCounts";

const CLOSED_KEY = "nav_closed_sections";
const readClosed = (): string[] => { try { return JSON.parse(localStorage.getItem(CLOSED_KEY) || "[]"); } catch { return []; } };

type Props = { role: UserRole; collapsed?: boolean; onToggle?: () => void; onNavigate?: () => void; variant?: "rail" | "drawer" };

/** Main navigation: role-specific sections with live badges. Rendered as a fixed rail on desktop and inside a drawer on phones. */
export default function Sidenavbar({ role, collapsed = false, onToggle, onNavigate, variant = "rail" }: Props) {
  const permissions = usePermissions();
  const portal = portalForRole(role);
  const counts = useNavCounts(role).data ?? {};
  const status = useQuery({ queryKey: ["health"], queryFn: health, refetchInterval: 60_000, staleTime: 55_000 });
  const up = status.data !== false;
  const [closed, setClosed] = useState<string[]>(readClosed);
  const toggleSection = (title: string) => setClosed((prev) => {
    const next = prev.includes(title) ? prev.filter((t) => t !== title) : [...prev, title];
    try { localStorage.setItem(CLOSED_KEY, JSON.stringify(next)); } catch { /* storage may be blocked */ }
    return next;
  });
  const compact = collapsed && variant === "rail";

  return (
    <aside className={`sidebar ${compact ? "is-collapsed" : ""} ${variant === "drawer" ? "sidebar-drawer" : ""}`} aria-label="Main navigation">
      <span className="sidebar-accent" aria-hidden="true" />
      <div className="brand">
        <span className="brand-mark">{APP_INITIAL}</span>
        {!compact && <span><strong>{APP_NAME}</strong><small className="portal-badge">{portal.name}</small></span>}
        {variant === "rail" && onToggle && <Tooltip title={compact ? "Expand menu" : "Collapse menu"} placement="right"><button type="button" className="rail-toggle" onClick={onToggle} aria-label={compact ? "Expand menu" : "Collapse menu"}>{compact ? <FiChevronsRight /> : <FiChevronsLeft />}</button></Tooltip>}
      </div>
      <nav>
        {navFor(role, permissions).map((section) => {
          const isClosed = !compact && closed.includes(section.title);
          const sectionCount = section.items.reduce((n, i) => n + (i.badge ? counts[i.badge] ?? 0 : 0), 0);
          return (
            <div key={section.title} className="nav-section">
              {!compact && (
                <button type="button" className="workspace-label" onClick={() => toggleSection(section.title)} aria-expanded={!isClosed}>
                  <span>{section.title}</span>
                  {isClosed && sectionCount > 0 && <em className="nav-badge">{sectionCount}</em>}
                  <FiChevronDown className={`section-caret ${isClosed ? "closed" : ""}`} />
                </button>
              )}
              {!isClosed && section.items.map(({ label, path, icon: Icon, badge, description }) => {
                const count = badge ? counts[badge] ?? 0 : 0;
                const link = (
                  <NavLink key={path + label} to={path} end={path === "/dashboard"} onClick={onNavigate} className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
                    <Icon />
                    {!compact && <span>{label}</span>}
                    {count > 0 && <em className={`nav-badge ${compact ? "dot" : ""}`}>{compact ? "" : count > 99 ? "99+" : count}</em>}
                  </NavLink>
                );
                return compact ? <Tooltip key={path + label} placement="right" title={<span><strong>{label}</strong>{count > 0 ? ` · ${count}` : ""}<br /><small>{description}</small></span>}>{link}</Tooltip> : link;
              })}
            </div>
          );
        })}
      </nav>
      {!compact && (
        <div className="sidebar-card">
          <span className={`status-dot ${up ? "health-ok" : "health-down"}`} />
          <div>
            <strong>{status.isLoading ? "Checking API…" : up ? "All systems operational" : "API unreachable"}</strong>
            <small><span className={`env-pill ${PROJECT.isProduction ? "prod" : ""}`}>{PROJECT.environment}</span> {status.dataUpdatedAt ? `checked ${new Intl.DateTimeFormat("en-IN", { timeStyle: "short" }).format(status.dataUpdatedAt)}` : ""}</small>
            {PROJECT.storefrontUrl && <a className="sidebar-link" href={PROJECT.storefrontUrl} target="_blank" rel="noreferrer">Open the shop <FiExternalLink /></a>}
          </div>
        </div>
      )}
    </aside>
  );
}

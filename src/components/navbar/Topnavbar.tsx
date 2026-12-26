import { usePermissions } from "../roles";
import { useEffect, useState, type ReactNode } from "react";
import { Avatar, Badge, Button, Descriptions, Dropdown, Modal, Tag, Tooltip } from "../../ui";
import { FiCheck, FiChevronDown, FiExternalLink, FiInbox, FiInfo, FiLogOut, FiMenu, FiMonitor, FiMoon, FiSearch, FiSettings, FiShield, FiSun, FiTruck } from "react-icons/fi";
import { useTheme, type ThemeChoice } from "../../theme";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { ROLE_LABELS } from "../../config/permissions";
import type { RootState, UserRole } from "../../types/auth";
import { APP_NAME } from "../../config/app";
import { pageMetaFor } from "../../config/navigation";
import { portalForRole } from "../../config/portals";
import { PROJECT } from "../../config/project";
import { logout } from "../../api/auth";
import { useEndSession } from "../useEndSession";
import CommandPalette from "./CommandPalette";
import NotificationBell from "./NotificationBell";
import { useNavCounts } from "./useNavCounts";

const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export default function Topnavbar({ role, onOpenMenu }: { role: UserRole; onOpenMenu?: () => void }) {
  const permissions = usePermissions();
  const STORE_ROLE_LABELS: Record<string, string> = { owner: "Store owner", manager: "Store manager", catalog: "Catalog", fulfilment: "Fulfilment" };
  const navigate = useNavigate(); const { pathname } = useLocation(); const endSession = useEndSession();
  const user = useSelector((s: RootState) => s.auth_slice.value);
  const roleLabel = user.staffRole?.name ?? (user.store ? STORE_ROLE_LABELS[user.store.role] : undefined) ?? ROLE_LABELS[role];
  const portal = portalForRole(role);
  const page = pageMetaFor(pathname, role, permissions);
  const counts = useNavCounts(role).data ?? {};
  const [searchOpen, setSearchOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  useEffect(() => { document.title = `${page.title} · ${portal.name} · ${APP_NAME}`; }, [page.title, portal.name]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearchOpen(true); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Clear the cached user and data so the next account on this browser starts clean.
  const handleLogout = async () => { try { await logout(); } finally { endSession(portal.key); } };
  const firstName = user.name?.split(" ")[0] || "there";
  const isDashboard = pathname === "/dashboard";
  // The one thing this role most often needs to react to.
  const alert = role === "vendor"
    ? { count: counts.ordersToFulfil ?? 0, icon: <FiTruck />, label: "Orders to ship", to: "/orders" }
    : { count: counts.enquiriesNew ?? 0, icon: <FiInbox />, label: "New customer enquiries", to: "/enquiries" };

  const theme = useTheme();
  const THEMES: { key: ThemeChoice; label: string; icon: ReactNode }[] = [{ key: "light", label: "Light", icon: <FiSun /> }, { key: "dark", label: "Dark", icon: <FiMoon /> }, { key: "system", label: "Same as device", icon: <FiMonitor /> }];
  const themeMenu = { items: THEMES.map((t) => ({ key: t.key, icon: t.icon, label: <span className="theme-option">{t.label}{theme.choice === t.key && <FiCheck />}</span> })), onClick: ({ key }: { key: string }) => theme.setTheme(key as ThemeChoice) };
  const menu = {
    items: [
      { key: "who", disabled: true, label: <div className="menu-identity"><strong>{user.name || user.email}</strong><small>{user.email}</small><span><Tag color={portal.accent}>{roleLabel}</Tag><Tag>{portal.name}</Tag></span></div> },
      { type: "divider" as const },
      { key: "settings", icon: <FiSettings />, label: "Account settings", onClick: () => navigate("/settings") },
      { key: "mfa", icon: <FiShield />, label: user.mfaEnabled ? "Two-factor sign-in: on" : "Turn on two-factor sign-in", onClick: () => navigate("/settings") },
      { key: "about", icon: <FiInfo />, label: "About this workspace", onClick: () => setAboutOpen(true) },
      { type: "divider" as const },
      { key: "logout", danger: true, icon: <FiLogOut />, label: "Sign out", onClick: handleLogout },
    ],
  };

  return (
    <header className="topbar">
      <div className="topbar-title">
        {onOpenMenu && <Button className="menu-button" icon={<FiMenu />} onClick={onOpenMenu} aria-label="Open menu" />}
        <span className="page-icon" aria-hidden="true"><page.icon /></span>
        <div>
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <span>{portal.name}</span>
            {page.section && <><i>/</i><span>{page.section}</span></>}
            {"parent" in page && page.parent && <><i>/</i><Link to={page.parent.path}>{page.parent.title}</Link></>}
            {!isDashboard && <><i>/</i><strong>{page.title}</strong></>}
          </nav>
          <h1>{isDashboard ? `${greeting()}, ${firstName}` : page.title}</h1>
          {page.description && <p className="page-description">{page.description}</p>}
        </div>
      </div>
      <div className="topbar-actions">
        <button type="button" className="search-trigger" onClick={() => setSearchOpen(true)} aria-label="Search pages"><FiSearch /><span>Search pages</span><kbd>{isMac ? "⌘" : "Ctrl"} K</kbd></button>
        <Tooltip title={alert.count ? `${alert.count} ${alert.label.toLowerCase()}` : alert.label}>
          <Badge count={alert.count} size="small" overflowCount={99}><Button shape="circle" icon={alert.icon} onClick={() => navigate(alert.to)} aria-label={alert.label} /></Badge>
        </Tooltip>
        <NotificationBell />
        <Dropdown menu={themeMenu} trigger={["click"]} placement="bottomRight">
          <Button shape="circle" icon={theme.resolved === "dark" ? <FiMoon /> : <FiSun />} aria-label={`Theme: ${THEMES.find((t) => t.key === theme.choice)!.label}. Change theme`} title="Light or dark theme" />
        </Dropdown>
        {PROJECT.storefrontUrl && <Tooltip title="Open the shop"><Button className="shop-link" shape="circle" icon={<FiExternalLink />} href={PROJECT.storefrontUrl} target="_blank" aria-label="Open the shop" /></Tooltip>}
        <Dropdown menu={menu} trigger={["click"]} placement="bottomRight">
          <button className="profile-button"><Avatar src={user.avatarUrl}>{(user.name || user.email || APP_NAME)[0].toUpperCase()}</Avatar><span><strong>{user.name || `${APP_NAME} user`}</strong><small>{roleLabel}</small></span><FiChevronDown className="profile-caret" /></button>
        </Dropdown>
      </div>
      <CommandPalette role={role} open={searchOpen} onClose={() => setSearchOpen(false)} />
      <Modal open={aboutOpen} onCancel={() => setAboutOpen(false)} footer={null} title="About this workspace">
        <Descriptions column={1} size="small" bordered items={[
          { label: "Project", children: `${PROJECT.name} multi-vendor marketplace` },
          { label: "Workspace", children: <span><Tag color={portal.accent}>{portal.name}</Tag>{portal.tagline}</span> },
          { label: "Signed in as", children: `${user.email} (${roleLabel})` },
          { label: "Two-factor sign-in", children: user.mfaEnabled ? <Tag color="green">On</Tag> : <Link to="/settings" onClick={() => setAboutOpen(false)}>Off — turn it on</Link> },
          { label: "Environment", children: <Tag color={PROJECT.isProduction ? "red" : "blue"}>{PROJECT.environment}</Tag> },
          { label: "API", children: <span className="mono">{PROJECT.apiUrl || "—"}</span> },
          { label: "Storefront", children: PROJECT.storefrontUrl ? <a href={PROJECT.storefrontUrl} target="_blank" rel="noreferrer">{PROJECT.storefrontUrl}</a> : "—" },
          { label: "Build", children: PROJECT.builtAt ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(PROJECT.builtAt)) : "—" },
        ]} />
      </Modal>
    </header>
  );
}

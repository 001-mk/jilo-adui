
import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { Drawer, message } from "../ui";
import { useEndSession } from "./useEndSession";
import Sidenavbar from "./navbar/Sidenavbar";
import Topnavbar from "./navbar/Topnavbar";
import { canAccess } from "../config/permissions";
import type { RootState } from "../types/auth";
import ErrorPage from "../pages/system/ErrorPage";
import LoadingScreen from "./LoadingScreen";
import PortalTheme from "./PortalTheme";
import AgreementGate from "./AgreementGate";
import StoreStatusBanner from "./StoreStatusBanner";
import { getCurrentUser, requiresSignIn, SESSION_EXPIRED_EVENT } from "../api/auth";
import { LOAD_AUTH_DATAS } from "../redux/auth.slice";
import { portalCssVars, portalForRole } from "../config/portals";

const COLLAPSED_KEY = "nav_collapsed";
const readCollapsed = () => { try { return localStorage.getItem(COLLAPSED_KEY) === "1"; } catch { return false; } };

export default function Layout() {
  const { pathname } = useLocation(); const dispatch = useDispatch();
  const user = useSelector((state: RootState) => state.auth_slice.value);
  const [checkFailed, setCheckFailed] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [menuOpen, setMenuOpen] = useState(false);

  const endSession = useEndSession();
  useEffect(() => setMenuOpen(false), [pathname]);
  // Signed out elsewhere or the refresh token expired: leave instead of showing errors on every panel.
  useEffect(() => {
    if (!user.role) return; // The initial session check handles its own errors.
    const onExpired = () => { message.warning("Your session has ended. Please sign in again."); endSession(user.role ? portalForRole(user.role).key : null); };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [endSession, user.role]);
  useEffect(() => {
    if (user.role) return;
    const controller = new AbortController();
    getCurrentUser(controller.signal)
      .then((payload) => {
        if (!controller.signal.aborted) dispatch(LOAD_AUTH_DATAS(payload));
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (requiresSignIn(error)) endSession();
        else setCheckFailed(true);
      });
    return () => controller.abort();
  }, [dispatch, endSession, user.role]);

  const toggle = () => setCollapsed((c) => { try { localStorage.setItem(COLLAPSED_KEY, c ? "0" : "1"); } catch { /* storage may be blocked */ } return !c; });

  if (!user.role && checkFailed) return <ErrorPage status={503} />;
  if (!user.role) return <LoadingScreen fullscreen />;
  const role = user.role;
  const portal = portalForRole(role);
  return (
    <PortalTheme portal={portal}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <div className={`app-shell ${collapsed ? "nav-collapsed" : ""}`}>
        <Sidenavbar role={role} collapsed={collapsed} onToggle={toggle} />
        <div className="app-main">
          <Topnavbar role={role} onOpenMenu={() => setMenuOpen(true)} />
          <main className="page-content" id="main-content" tabIndex={-1}>{role === "vendor" && <StoreStatusBanner />}{canAccess(role, pathname, user.permissions) ? <Outlet /> : <ErrorPage status={403} />}</main>
          <AgreementGate />
        </div>
        <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} placement="left" size={290} closable={false} rootClassName="nav-drawer" styles={{ body: { padding: 0, background: portal.sidebar } }}>
          <div data-portal={portal.key} style={{ height: "100%", ...portalCssVars(portal) }}><Sidenavbar role={role} variant="drawer" onNavigate={() => setMenuOpen(false)} /></div>
        </Drawer>
      </div>
    </PortalTheme>
  );
}

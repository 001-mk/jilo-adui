import type { CSSProperties } from "react";
import { useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FiHeadphones, FiSettings, FiShield, FiShoppingBag } from "react-icons/fi";
import { APP_INITIAL, APP_NAME } from "../../config/app";
import { PORTALS, type PortalKey } from "../../config/portals";
import { getCurrentUser } from "../../api/auth";

const ICONS: Record<PortalKey, typeof FiShield> = { superadmin: FiShield, admin: FiSettings, staff: FiHeadphones, vendor: FiShoppingBag };
const ORDER: PortalKey[] = ["vendor", "staff", "admin", "superadmin"];

/** Landing page: pick the sign-in that matches your role. Signed-in users go straight to their dashboard. */
export default function PortalChooser() {
  const navigate = useNavigate();
  useEffect(() => {
    const controller = new AbortController();
    getCurrentUser(controller.signal).then(() => { if (!controller.signal.aborted) navigate("/dashboard", { replace: true }); }).catch(() => undefined);
    return () => controller.abort();
  }, [navigate]);
  return (
    <main className="portal-chooser">
      <div className="portal-chooser-inner">
        <div className="auth-logo" style={{ "--p-accent": PORTALS.admin.accent, "--p-accent-light": PORTALS.admin.accentLight } as CSSProperties} data-portal="admin"><span>{APP_INITIAL}</span><strong>{APP_NAME}</strong></div>
        <h1>Choose your workspace</h1>
        <p>Each team signs in through its own portal. Pick the one that matches your account.</p>
        <div className="portal-grid">
          {ORDER.map((key) => {
            const p = PORTALS[key]; const Icon = ICONS[key];
            return (
              <Link key={key} to={`/login/${key}`} className="portal-card" style={{ "--p-accent": p.accent, "--p-accent-light": p.accentLight } as CSSProperties}>
                <span className="portal-icon"><Icon /></span>
                <strong>{p.name}</strong>
                <span>{p.tagline}. {p.perks[0]}.</span>
                <em>Sign in as {p.short.toLowerCase()} →</em>
              </Link>
            );
          })}
        </div>
        <p style={{ marginTop: 34 }}>Want to sell on {APP_NAME}? <Link to="/vendor/apply" style={{ color: PORTALS.vendor.accentLight, fontWeight: 600 }}>Apply to become a seller</Link></p>
      </div>
    </main>
  );
}

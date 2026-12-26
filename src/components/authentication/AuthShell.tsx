import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { FiCheckCircle, FiShield } from "react-icons/fi";
import { APP_INITIAL, APP_NAME } from "../../config/app";
import { PORTALS, type Portal } from "../../config/portals";
import PortalTheme from "../PortalTheme";

/** Split-screen sign-in layout, styled per portal. */
export default function AuthShell({ children, eyebrow, title, description, portal = PORTALS.admin, footer }: { children: ReactNode; eyebrow: string; title: string; description: string; portal?: Portal; footer?: ReactNode }) {
  return (
    <PortalTheme portal={portal}>
      <main className="auth-page">
        <section className="auth-showcase">
          <div className="auth-showcase-content">
            <div className="auth-logo"><span>{APP_INITIAL}</span><strong>{APP_NAME} <small className="portal-badge">{portal.name}</small></strong></div>
            <div className="auth-copy"><span>{portal.tagline}</span><h1>{portal.headline}</h1></div>
            <div className="auth-perks">{portal.perks.map((perk) => <div key={perk}><FiCheckCircle /> {perk}</div>)}</div>
          </div>
          <div className="auth-glow auth-glow-one" /><div className="auth-glow auth-glow-two" />
        </section>
        <section className="auth-form-side">
          <div className="auth-form-wrap">
            <div className="auth-mobile-logo"><span>{APP_INITIAL}</span><strong>{APP_NAME} · {portal.name}</strong></div>
            <span className="auth-eyebrow">{eyebrow}</span>
            <h2>{title}</h2>
            <p className="auth-description">{description}</p>
            {children}
            <p className="auth-security"><FiShield /> Protected with encrypted, secure sessions</p>
            {footer ?? <p className="auth-portal-switch">Not a {portal.short.toLowerCase()}? <Link to="/">Choose another portal</Link></p>}
          </div>
        </section>
      </main>
    </PortalTheme>
  );
}

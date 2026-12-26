import { Button, Typography } from "../../ui";
import { FiAlertTriangle, FiArrowLeft, FiCompass, FiGrid, FiLock, FiRefreshCw, FiSearch, FiShoppingBag, FiWifiOff, FiZap } from "react-icons/fi";
import type { IconType } from "react-icons";
import { useEffect, useState } from "react";
import { isRouteErrorResponse, useNavigate, useRouteError } from "react-router-dom";
import { getRequestId } from "../../api/auth";

const RELOAD_KEY = "chunk-reload-at";

/** A lazy page's file is gone: a new version was deployed while the panel was open. */
const isChunkError = (e: unknown) =>
  e instanceof Error && /dynamically imported module|Importing a module script failed|Failed to fetch|ChunkLoadError|Loading chunk/i.test(e.message);

type Kind = "404" | "403" | "offline" | "update" | "500";

const COPY: Record<Kind, { code: string; icon: IconType; tone: "info" | "warning" | "danger"; title: string; text: string }> = {
  "404": { code: "404", icon: FiCompass, tone: "info", title: "Page not found", text: "The page may have moved or no longer exists. Check the address, or use search (Ctrl K) to find it." },
  "403": { code: "403", icon: FiLock, tone: "warning", title: "Access restricted", text: "Your role doesn't include this section. Ask a Super Admin if you need it." },
  offline: { code: "Offline", icon: FiWifiOff, tone: "warning", title: "You're offline", text: "Check your internet connection. The page will work again once you're back online." },
  update: { code: "Update", icon: FiZap, tone: "info", title: "A new version is available", text: "The panel was updated while you had it open. Reload to continue; nothing you saved is lost." },
  "500": { code: "500", icon: FiAlertTriangle, tone: "danger", title: "Something went wrong", text: "We couldn't load this section. Your data is safe. Try again, and if it keeps happening send the reference below to support." },
};

export default function ErrorPage({ status }: { status?: number }) {
  const error = useRouteError();
  const navigate = useNavigate();
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  const code = status ?? (isRouteErrorResponse(error) ? error.status : 500);
  const chunk = isChunkError(error);
  const kind: Kind = code === 404 ? "404" : code === 403 ? "403" : !online ? "offline" : chunk ? "update" : "500";

  // After a deploy, reload once automatically; the guard stops a reload loop if the file is really missing.
  useEffect(() => {
    if (kind !== "update") return;
    let last = 0;
    try { last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0); } catch { /* storage blocked */ }
    if (Date.now() - last > 30_000) {
      try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch { /* storage blocked */ }
      window.location.reload();
    }
  }, [kind]);

  useEffect(() => { if (kind === "500" && error) console.error(error); }, [kind, error]);

  const copy = COPY[kind];
  const reference = kind === "500" ? getRequestId(error) ?? (error instanceof Error ? error.name : undefined) : undefined;
  const reload = kind === "update" || kind === "offline" || kind === "500";
  const Icon = copy.icon;
  return <div className="error-page" role="alert">
    <section className={`error-card is-${copy.tone}`}>
      <span className="error-code" aria-hidden>{copy.code}</span>
      <span className="error-icon" aria-hidden><Icon /></span>
      <h1>{copy.title}</h1>
      <p>{copy.text}</p>
      {reference && <div className="error-ref">Reference <Typography.Text code copyable={{ text: reference }}>{reference}</Typography.Text></div>}
      <div className="error-actions">
        {reload && <Button type="primary" icon={<FiRefreshCw />} onClick={() => window.location.reload()}>Reload</Button>}
        <Button icon={<FiArrowLeft />} onClick={() => navigate(-1)}>Go back</Button>
        {!reload && <Button type="primary" icon={<FiGrid />} onClick={() => navigate("/dashboard")}>Dashboard</Button>}
      </div>
      {(kind === "404" || kind === "403") && <nav className="error-links" aria-label="Popular pages">
        <span>Or jump to</span>
        <button type="button" onClick={() => navigate("/dashboard")}><FiGrid /> Dashboard</button>
        <button type="button" onClick={() => navigate("/orders")}><FiShoppingBag /> Orders</button>
        <button type="button" onClick={() => { const search = document.querySelector<HTMLButtonElement>(".search-trigger"); if (search) search.click(); else navigate("/dashboard"); }}><FiSearch /> Search pages</button>
      </nav>}
    </section>
  </div>;
}

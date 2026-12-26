import { Alert, Switch, message } from "../ui";
import { useEffect, useState } from "react";
import { FiBell } from "react-icons/fi";
import { apiGet, apiPost, getAuthError } from "../api/auth";

type State = "unsupported" | "off-server" | "denied" | "on" | "off";
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const toKey = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(b64.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
const key = () => apiGet<{ publicKey: string | null }>("/notifications/push/key").then((r) => r.publicKey);

async function current(): Promise<State> {
  if (!supported()) return "unsupported";
  if (!(await key())) return "off-server";
  if (Notification.permission === "denied") return "denied";
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ? "on" : "off";
}

/** New orders, returns and tickets as desktop or phone notifications, per browser. */
export default function PushCard() {
  const [state, setState] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { current().then(setState).catch(() => setState("off-server")); }, []);
  if (!state || state === "off-server") return null;
  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) {
        const publicKey = await key();
        if (!publicKey) return setState("off-server");
        if ((await Notification.requestPermission()) !== "granted") return setState("denied");
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        await navigator.serviceWorker.ready;
        const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) }));
        const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
        await apiPost("/notifications/push/subscribe", { endpoint: json.endpoint, keys: json.keys });
        setState("on");
        message.success("Notifications are on for this browser");
      } else {
        const sub = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
        if (sub) { await apiPost("/notifications/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => undefined); await sub.unsubscribe(); }
        setState("off");
      }
    } catch (e) {
      message.error(getAuthError(e));
    } finally {
      setBusy(false);
    }
  };
  return <article className="panel" style={{ padding: 20 }}>
    <div className="panel-heading"><div><span>Alerts</span><h3><FiBell /> Notifications on this browser</h3></div>{(state === "on" || state === "off") && <Switch checked={state === "on"} loading={busy} onChange={toggle} aria-label="Notifications on this browser" />}</div>
    <p className="modal-copy">New orders, returns, payouts and support replies appear on this computer or phone even when the panel is closed. Turn them on separately on each device.</p>
    {state === "denied" && <Alert type="warning" showIcon message="Notifications are blocked for this site. Allow them in your browser's site settings." />}
    {state === "unsupported" && <Alert type="info" showIcon message="This browser doesn't support notifications." />}
  </article>;
}

import { useEffect, useRef, useState } from "react";
import { Alert, Button, Result, Spin } from "../../ui";
import { FiArrowRight } from "react-icons/fi";
import { Link, useSearchParams } from "react-router-dom";
import AuthShell from "./AuthShell";
import { getAuthError, verifyEmail } from "../../api/auth";
import { PORTALS } from "../../config/portals";

/** Opens the link from the "Confirm your email" message (sellers applying through the Seller Hub). */
export default function VerifyEmail() {
  const token = useSearchParams()[0].get("token") || "";
  const [state, setState] = useState<"working" | "done" | "error">(token ? "working" : "error");
  const [error, setError] = useState(token ? "" : "This link is missing its security token. Ask for a new confirmation email.");
  const started = useRef(false);
  useEffect(() => {
    if (!token || started.current) return;
    started.current = true; // the token works once: don't send it twice in development (StrictMode)
    verifyEmail(token).then(() => setState("done")).catch((e) => { setError(getAuthError(e)); setState("error"); });
  }, [token]);
  return (
    <AuthShell portal={PORTALS.vendor} eyebrow="Email confirmation" title={state === "done" ? "Email confirmed" : "Confirming your email"} description="Confirming your email keeps your seller account secure.">
      {state === "working" && <div style={{ textAlign: "center", padding: 24 }}><Spin size="large" /></div>}
      {state === "done" && <Result status="success" title="Thank you, your email is confirmed" subTitle="Continue your store application, or sign in to the Seller Hub."
        extra={<Link to="/vendor/apply"><Button type="primary" className="auth-submit">Continue <FiArrowRight /></Button></Link>} />}
      {state === "error" && <><Alert className="auth-alert" type="error" showIcon message={error || "This link has expired or was already used."} description="Sign in and use “Resend link” to get a new confirmation email." />
        <Link to="/vendor/apply"><Button block type="primary" className="auth-submit">Go to seller sign-in <FiArrowRight /></Button></Link></>}
    </AuthShell>
  );
}

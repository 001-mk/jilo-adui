import { useEffect, useState, type ReactNode } from "react";
import { Alert, Button, Form, Input } from "../../ui";
import { FiArrowRight, FiKey, FiLock, FiMail } from "react-icons/fi";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { Turnstile } from "@marsidev/react-turnstile";
import AuthShell from "./AuthShell";
import { completeMfaLogin, getAuthError, getCurrentUser, login, logout, normalizeUser, panelRole, type BackendUser } from "../../api/auth";
import { LOAD_AUTH_DATAS } from "../../redux/auth.slice";
import { TURNSTILE_SITE_KEY } from "../../config/app";
import { PORTALS, isPortalKey, portalForRole, rememberPortal } from "../../config/portals";
import { vendorPortalApi } from "../../api/admin";

type Credentials = { email: string; password: string };

/** Sign-in for one portal (/login/:portal). Accounts of another role are signed out again and pointed to their own portal. */
export default function Login() {
  const { portal: key } = useParams();
  const navigate = useNavigate(); const dispatch = useDispatch();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ReactNode>("");
  const [mfaToken, setMfaToken] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  const portal = isPortalKey(key) ? PORTALS[key] : null;

  useEffect(() => {
    if (!portal) return;
    const controller = new AbortController();
    getCurrentUser(controller.signal).then((user) => { if (!controller.signal.aborted && user.role === portal.role) { dispatch(LOAD_AUTH_DATAS(user)); navigate("/dashboard", { replace: true }); } }).catch(() => undefined);
    return () => controller.abort();
  }, [dispatch, navigate, portal]);

  if (!portal) return <Navigate to="/" replace />;

  const finish = async (user: BackendUser) => {
    const role = panelRole(user.role);
    if (role === portal.role) {
      rememberPortal(portal.key);
      // /auth/me carries the permissions that decide menus and pages.
      dispatch(LOAD_AUTH_DATAS(await getCurrentUser().catch(() => normalizeUser(user))));
      navigate("/dashboard", { replace: true });
      return;
    }
    // A seller whose application is not approved yet is still a customer account.
    if (portal.key === "vendor" && user.role === "customer") {
      const application = await vendorPortalApi.myApplication().catch(() => null);
      navigate(application ? "/vendor/application" : "/vendor/apply", { replace: true });
      return;
    }
    await logout();
    if (!role) { setError("This account doesn't have access to any workspace. Customers shop on the storefront."); return; }
    const right = portalForRole(role);
    setError(<span>This is a {right.short.toLowerCase()} account. Please use the <Link to={`/login/${right.key}`}>{right.name}</Link> sign-in.</span>);
  };
  const submit = async (values: Credentials) => {
    setLoading(true); setError("");
    try {
      const result = await login(values.email, values.password, turnstileToken || undefined);
      if (result.mfaRequired && result.mfaToken) setMfaToken(result.mfaToken);
      else if (result.user) await finish(result.user);
    } catch (e) { setError(getAuthError(e)); } finally { setLoading(false); }
  };
  const verify = async ({ code }: { code: string }) => {
    setLoading(true); setError("");
    try { await finish((await completeMfaLogin(mfaToken, code)).user); } catch (e) { setError(getAuthError(e)); } finally { setLoading(false); }
  };

  return (
    <AuthShell portal={portal} eyebrow={mfaToken ? "Identity check" : portal.name} title={mfaToken ? "Enter your security code" : `Sign in as ${portal.short.toLowerCase()}`} description={mfaToken ? "Use the 6-digit code from your authenticator, or a recovery code." : portal.tagline}
      footer={portal.key === "vendor" ? <p className="auth-portal-switch">New seller? <Link to="/vendor/apply">Apply to sell</Link> · <Link to="/">Other portals</Link></p> : undefined}>
      {error && <Alert className="auth-alert" type="error" showIcon message={error} />}
      {mfaToken ? (
        <Form layout="vertical" onFinish={verify} requiredMark={false}>
          <Form.Item label="Authentication code" name="code" rules={[{ required: true, pattern: /^(\d{6}|[A-Za-z2-9]{4}-[A-Za-z2-9]{4})$/, message: "Enter a valid authentication or recovery code" }]}><Input className="auth-input auth-code" prefix={<FiKey />} placeholder="000000" autoComplete="one-time-code" maxLength={9} autoFocus /></Form.Item>
          <Button block type="primary" htmlType="submit" loading={loading} className="auth-submit">Verify and continue <FiArrowRight /></Button>
          <button type="button" className="auth-text-button" onClick={() => { setMfaToken(""); setError(""); }}>Use another account</button>
        </Form>
      ) : (
        <Form layout="vertical" onFinish={submit} requiredMark={false}>
          <Form.Item label="Email address" name="email" normalize={(v) => v?.trim()} rules={[{ required: true, message: "Enter your email address" }, { type: "email", message: "Enter a valid email address" }]}><Input className="auth-input" prefix={<FiMail />} placeholder="you@company.com" autoComplete="email" autoFocus /></Form.Item>
          <Form.Item label={<span className="auth-label-row"><span>Password</span><Link to={`/forgot-password?portal=${portal.key}`}>Forgot password?</Link></span>} name="password" rules={[{ required: true, message: "Enter your password" }]}><Input.Password className="auth-input" prefix={<FiLock />} placeholder="Enter your password" autoComplete="current-password" /></Form.Item>
          {TURNSTILE_SITE_KEY && <Turnstile siteKey={TURNSTILE_SITE_KEY} onSuccess={setTurnstileToken} onExpire={() => setTurnstileToken("")} options={{ theme: "light", size: "flexible" }} />}
          <Button block type="primary" htmlType="submit" loading={loading} disabled={Boolean(TURNSTILE_SITE_KEY) && !turnstileToken} className="auth-submit">Sign in to {portal.name} <FiArrowRight /></Button>
        </Form>
      )}
    </AuthShell>
  );
}

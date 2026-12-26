import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Alert, Button, Form, Input, Result, Segmented, Spin, Steps, message } from "../../ui";
import { FiArrowRight, FiLock, FiMail, FiUser } from "react-icons/fi";
import AuthShell from "../../components/authentication/AuthShell";
import StoreForm from "../../components/StoreForm";
import { getAccount, getAuthError, login, logout, register, resendVerification, type BackendUser } from "../../api/auth";
import { vendorPortalApi, type StoreInput } from "../../api/admin";
import { PORTALS } from "../../config/portals";

type Account = BackendUser & { emailVerifiedAt?: string | null };
const portal = PORTALS.vendor;

/** Seller onboarding: create (or sign in to) a customer account, confirm the email, then submit the store for approval. */
export default function VendorApply() {
  const navigate = useNavigate();
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"register" | "login">("register");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = async () => {
    try {
      const me = await getAccount();
      if (me.role === "vendor") { navigate("/login/vendor", { replace: true }); return; }
      if (me.role === "customer" && (await vendorPortalApi.myApplication().catch(() => null))) { navigate("/vendor/application", { replace: true }); return; }
      setAccount(me);
    } catch {
      setAccount(null);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { refresh(); }, []);

  const createAccount = async (v: { firstName: string; lastName?: string; email: string; phone?: string; password: string }) => {
    setBusy(true); setError("");
    try { await register({ ...v, lastName: v.lastName || undefined, phone: v.phone || undefined }); await refresh(); } catch (e) { setError(getAuthError(e)); } finally { setBusy(false); }
  };
  const signIn = async (v: { email: string; password: string }) => {
    setBusy(true); setError("");
    try {
      const r = await login(v.email, v.password);
      if (r.mfaRequired) { setError("This account uses two-factor sign-in. Sign in through the Seller Hub instead."); return; }
      await refresh();
    } catch (e) { setError(getAuthError(e)); } finally { setBusy(false); }
  };
  const apply = async (data: StoreInput) => {
    setBusy(true); setError("");
    try { await vendorPortalApi.apply(data); navigate("/vendor/application", { replace: true }); } catch (e) { setError(getAuthError(e)); } finally { setBusy(false); }
  };

  const staffAccount = account && account.role !== "customer";
  const step = !account ? 0 : !account.emailVerifiedAt ? 1 : 2;

  return (
    <AuthShell portal={portal} eyebrow="Become a seller" title="Open your store" description="Three quick steps. Our team reviews every application and emails you the decision."
      footer={<p className="auth-portal-switch">Already selling? <Link to="/login/vendor">Sign in to the Seller Hub</Link></p>}>
      {loading ? <Spin /> : (
        <>
          <Steps className="wizard-steps" size="small" current={step} items={[{ title: "Account" }, { title: "Verify email" }, { title: "Store details" }]} />
          {error && <Alert className="auth-alert" type="error" showIcon message={error} />}
          {staffAccount ? (
            <Result status="info" title="You're signed in with a team account" subTitle="Sellers need their own account. Sign out to create one." extra={<Button onClick={async () => { await logout(); setAccount(null); }}>Sign out</Button>} />
          ) : step === 0 ? (
            <>
              <Segmented block value={mode} onChange={(v) => { setMode(v as typeof mode); setError(""); }} options={[{ value: "register", label: "I'm new" }, { value: "login", label: "I have an account" }]} style={{ marginBottom: 18 }} />
              {mode === "register" ? (
                <Form layout="vertical" requiredMark={false} onFinish={createAccount}>
                  <div className="form-grid">
                    <Form.Item name="firstName" label="First name" rules={[{ required: true, max: 80 }]}><Input className="auth-input" prefix={<FiUser />} autoComplete="given-name" /></Form.Item>
                    <Form.Item name="lastName" label="Last name" rules={[{ max: 80 }]}><Input className="auth-input" autoComplete="family-name" /></Form.Item>
                  </div>
                  <Form.Item name="email" label="Email" rules={[{ required: true, type: "email" }]}><Input className="auth-input" prefix={<FiMail />} autoComplete="email" /></Form.Item>
                  <Form.Item name="phone" label="Mobile (optional)" rules={[{ pattern: /^\+?[0-9]{7,15}$/, message: "7–15 digits" }]}><Input className="auth-input" inputMode="tel" /></Form.Item>
                  <Form.Item name="password" label="Password" extra="At least 10 characters." rules={[{ required: true, min: 10, max: 128 }]}><Input.Password className="auth-input" prefix={<FiLock />} autoComplete="new-password" /></Form.Item>
                  <Button block type="primary" htmlType="submit" loading={busy} className="auth-submit">Create account <FiArrowRight /></Button>
                </Form>
              ) : (
                <Form layout="vertical" requiredMark={false} onFinish={signIn}>
                  <Form.Item name="email" label="Email" rules={[{ required: true, type: "email" }]}><Input className="auth-input" prefix={<FiMail />} autoComplete="email" /></Form.Item>
                  <Form.Item name="password" label="Password" rules={[{ required: true }]}><Input.Password className="auth-input" prefix={<FiLock />} autoComplete="current-password" /></Form.Item>
                  <Button block type="primary" htmlType="submit" loading={busy} className="auth-submit">Continue <FiArrowRight /></Button>
                </Form>
              )}
            </>
          ) : step === 1 ? (
            <Result status="info" title="Confirm your email" subTitle={`We sent a link to ${account!.email}. Open it, then come back here.`}
              extra={<><Button type="primary" loading={busy} onClick={async () => { setBusy(true); await refresh(); setBusy(false); }}>I&apos;ve confirmed it</Button><Button onClick={() => resendVerification().then(() => message.success("Link sent")).catch((e) => message.error(getAuthError(e)))}>Resend link</Button></>} />
          ) : (
            <StoreForm kyc submitText="Submit application" loading={busy} onSubmit={apply} initial={{ contactEmail: account!.email } as never} />
          )}
        </>
      )}
    </AuthShell>
  );
}

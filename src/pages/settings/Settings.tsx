import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Avatar, Button, Dropdown, Form, Input, Modal, Popconfirm, QRCode, Skeleton, Space, Table, Tag, Typography, message } from "../../ui";
import { FiCheckCircle, FiChevronDown, FiKey, FiLock, FiLogOut, FiMail, FiMonitor, FiShield, FiUser } from "react-icons/fi";
import { useDispatch, useSelector } from "react-redux";
import { accountApi, dateLabel, type Profile, type Session } from "../../api/admin";
import { getAuthError, getCurrentUser } from "../../api/auth";
import { LOAD_AUTH_DATAS } from "../../redux/auth.slice";
import type { RootState } from "../../types/auth";
import { ImageInput, PageHero } from "../../components/ui";
import { useEndSession } from "../../components/useEndSession";
import PushCard from "../../components/PushCard";

const CODE_RULE = { required: true, pattern: /^(\d{6}|[A-Za-z2-9]{4}-[A-Za-z2-9]{4})$/, message: "Enter the 6-digit code or a recovery code" };
const device = (ua: string | null) => { if (!ua) return "Unknown device"; const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser"; const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : ""; return [browser, os].filter(Boolean).join(" on "); };

/** Re-reads the signed-in user so the top bar shows a new name or photo straight away. */
function useReloadUser() {
  const dispatch = useDispatch();
  return () => getCurrentUser().then((u) => dispatch(LOAD_AUTH_DATAS(u)));
}

type ProfileForm = { firstName: string; lastName: string; phone: string; avatarUrl: string | null };

function ProfileCard({ profile }: { profile?: Profile }) {
  const [form] = Form.useForm<ProfileForm>(); const client = useQueryClient(); const reloadUser = useReloadUser();
  useEffect(() => { if (profile) form.setFieldsValue({ firstName: profile.firstName, lastName: profile.lastName ?? "", phone: profile.phone ?? "", avatarUrl: profile.avatarUrl }); }, [profile]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useMutation({
    mutationFn: (v: ProfileForm) => accountApi.updateProfile({ firstName: v.firstName.trim(), lastName: (v.lastName ?? "").trim(), phone: (v.phone ?? "").replace(/[\s-]/g, ""), avatarUrl: v.avatarUrl ?? "" }),
    onSuccess: (p) => { client.setQueryData(["my-profile"], p); void reloadUser(); message.success("Profile updated"); },
    onError: (e) => message.error(getAuthError(e)),
  });
  return <article className="panel"><div className="panel-heading"><div><span>You</span><h3><FiUser /> Profile</h3></div></div>
    {!profile ? <Skeleton active paragraph={{ rows: 4 }} /> : <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
      <Form.Item name="avatarUrl" label="Photo" extra="Shown in the top bar of the panel."><ImageInput folder="avatars" /></Form.Item>
      <div className="form-grid">
        <Form.Item name="firstName" label="First name" rules={[{ required: true, whitespace: true, max: 80 }]}><Input autoComplete="given-name" /></Form.Item>
        <Form.Item name="lastName" label="Last name" rules={[{ max: 80 }]}><Input autoComplete="family-name" /></Form.Item>
      </div>
      <Form.Item name="phone" label="Mobile number" extra="For urgent account alerts. Leave empty to remove." rules={[{ validator: async (_, v?: string) => { const d = (v ?? "").replace(/[\s-]/g, ""); if (d && !/^\+?\d{7,15}$/.test(d)) throw new Error("7–15 digits, optionally starting with +"); } }]}><Input inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" /></Form.Item>
      <Form.Item label="Email" extra="Ask a super admin to change the email you sign in with."><Input value={profile.email} disabled suffix={profile.emailVerifiedAt ? <Tag color="green">Verified</Tag> : <Tag color="orange">Not verified</Tag>} /></Form.Item>
      <Button type="primary" htmlType="submit" loading={save.isPending}>Save profile</Button>
    </Form>}
  </article>;
}

function PasswordCard({ changedAt }: { changedAt?: string | null }) {
  const client = useQueryClient();
  const [form] = Form.useForm(); const email = useSelector((s: RootState) => s.auth_slice.value.email || "");
  const emailName = email.split("@")[0]?.toLowerCase() ?? "";
  const change = useMutation({ mutationFn: ({ currentPassword, newPassword }: { currentPassword: string; newPassword: string }) => accountApi.changePassword(currentPassword, newPassword), onSuccess: () => { message.success("Password changed. Other devices have been signed out."); form.resetFields(); void client.invalidateQueries({ queryKey: ["sessions"] }); void client.invalidateQueries({ queryKey: ["my-profile"] }); }, onError: (error) => { const text = getAuthError(error); const field = text.toLowerCase().includes("password") ? (text.toLowerCase().includes("current") ? "currentPassword" : "newPassword") : null; if (field) form.setFields([{ name: field, errors: [text] }]); else message.error(text); } });
  return <article className="panel"><div className="panel-heading"><div><span>Sign-in</span><h3><FiKey /> Password</h3></div></div>
    <p className="modal-copy">{changedAt ? `Last changed ${dateLabel(changedAt)}.` : "Never changed since the account was created."} Changing it signs out your other devices.</p>
    <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => change.mutate(v)} style={{ maxWidth: 420 }}>
      <Form.Item name="currentPassword" label="Current password" rules={[{ required: true }]}><Input.Password autoComplete="current-password" /></Form.Item>
      <Form.Item name="newPassword" label="New password" extra={emailName.length >= 4 ? `Use 10–128 characters and do not include “${emailName}”, the name from your email address.` : "Use 10–128 characters."} rules={[{ required: true, min: 10, max: 128, message: "Use 10–128 characters" }, { validator: async (_, value?: string) => { if (value && emailName.length >= 4 && value.toLowerCase().includes(emailName)) throw new Error(`Choose a password that does not include “${emailName}” from your email address`); } }]} hasFeedback><Input.Password autoComplete="new-password" /></Form.Item>
      <Form.Item name="confirm" label="Confirm new password" dependencies={["newPassword"]} hasFeedback rules={[{ required: true }, ({ getFieldValue }) => ({ validator: async (_, v) => { if (v && v !== getFieldValue("newPassword")) throw new Error("Passwords do not match"); } })]}><Input.Password autoComplete="new-password" /></Form.Item>
      <Button type="primary" htmlType="submit" loading={change.isPending}>Change password</Button>
    </Form>
  </article>;
}

function TwoFactorCard() {
  const enabled = useSelector((s: RootState) => s.auth_slice.value.mfaEnabled);
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null); const [codes, setCodes] = useState<string[] | null>(null); const [disabling, setDisabling] = useState(false);
  const reloadUser = useReloadUser();
  const onError = (e: unknown) => message.error(getAuthError(e));
  const start = useMutation({ mutationFn: accountApi.mfaSetup, onSuccess: setSetup, onError });
  const enable = useMutation({ mutationFn: ({ code }: { code: string }) => accountApi.mfaEnable(code), onSuccess: (r) => { setSetup(null); setCodes(r.recoveryCodes); void reloadUser(); }, onError });
  const disable = useMutation({ mutationFn: ({ password, code }: { password: string; code: string }) => accountApi.mfaDisable(password, code), onSuccess: () => { message.success("Two-factor authentication turned off"); setDisabling(false); void reloadUser(); }, onError });
  return <article className="panel"><div className="panel-heading"><div><span>Security</span><h3><FiShield /> Two-factor authentication</h3></div>{enabled ? <Tag color="green">On</Tag> : <Tag color="orange">Off</Tag>}</div>
    <p className="modal-copy">{enabled ? "Sign-in asks for a code from your authenticator app." : "Add a second step at sign-in with an authenticator app. Required to access finance and payouts."}</p>
    {enabled ? <Button danger onClick={() => setDisabling(true)}>Turn off</Button> : !setup && <Button type="primary" loading={start.isPending} onClick={() => start.mutate()}>Set up authenticator</Button>}
    {setup && <div className="mfa-setup">
      <QRCode value={setup.otpauthUrl} size={180} />
      <div><p>Scan with Google Authenticator, 1Password, Authy or similar. Can&apos;t scan? Enter this key:</p><Typography.Text code copyable className="mono">{setup.secret}</Typography.Text>
        <Form layout="vertical" requiredMark={false} onFinish={(v) => enable.mutate(v)} className="mt-3"><Form.Item name="code" label="Code from the app" rules={[CODE_RULE]}><Input inputMode="numeric" autoComplete="one-time-code" maxLength={9} style={{ maxWidth: 200 }} /></Form.Item><Space><Button type="primary" htmlType="submit" loading={enable.isPending}>Verify & turn on</Button><Button onClick={() => setSetup(null)}>Cancel</Button></Space></Form></div>
    </div>}
    <Modal open={Boolean(codes)} title="Save your recovery codes" closable={false} mask={{ closable: false }} footer={<Button type="primary" onClick={() => setCodes(null)}>I&apos;ve saved them</Button>}>
      <Alert type="warning" showIcon message="Each code works once if you lose your phone. They will not be shown again." />
      <Typography.Paragraph copyable={{ text: codes?.join("\n") }} className="recovery-codes mono">{codes?.map((c) => <span key={c}>{c}</span>)}</Typography.Paragraph>
    </Modal>
    <Modal open={disabling} title="Turn off two-factor authentication?" footer={null} onCancel={() => setDisabling(false)} destroyOnHidden>
      <Form layout="vertical" requiredMark={false} onFinish={(v) => disable.mutate(v)}>
        <Form.Item name="password" label="Password" rules={[{ required: true }]}><Input.Password autoComplete="current-password" /></Form.Item>
        <Form.Item name="code" label="Authenticator or recovery code" rules={[CODE_RULE]}><Input autoComplete="one-time-code" /></Form.Item>
        <Button danger block htmlType="submit" loading={disable.isPending}>Turn off</Button>
      </Form>
    </Modal>
  </article>;
}

function SessionsCard({ query }: { query: ReturnType<typeof useSessions> }) {
  const endSession = useEndSession(); const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ["sessions"] });
  const onError = (e: unknown) => message.error(getAuthError(e));
  // Clear the cached user too, or the app would keep showing a session the API has already revoked.
  const logoutAll = useMutation({ mutationFn: accountApi.logoutAll, onSuccess: () => endSession(), onError });
  const logoutOthers = useMutation({ mutationFn: accountApi.logoutOthers, onSuccess: () => { message.success("Signed out of your other devices"); void refresh(); }, onError });
  const revoke = useMutation({ mutationFn: accountApi.revokeSession, onSuccess: () => { message.success("Device signed out"); void refresh(); }, onError: (e) => { onError(e); void refresh(); } });
  const sessions = [...(query.data ?? [])].sort((a, b) => Number(Boolean(b.current)) - Number(Boolean(a.current)));
  const others = sessions.filter((s) => !s.current).length;
  return <article className="panel directory-panel"><div className="panel-heading"><div><span>Devices</span><h3><FiMonitor /> Where you&apos;re signed in</h3></div>
    <Space.Compact style={{ width: "auto" }}>
      <Button icon={<FiLogOut />} disabled={!others} loading={logoutOthers.isPending} onClick={() => Modal.confirm({ title: `Sign out ${others} other device${others === 1 ? "" : "s"}?`, content: "You stay signed in here. Do this if you signed in on a shared or lost device.", okText: "Sign out others", onOk: () => logoutOthers.mutateAsync() })}>Sign out other devices</Button>
      <Dropdown menu={{ items: [{ key: "all", danger: true, label: "Sign out everywhere, including here" }], onClick: () => Modal.confirm({ title: "Sign out of every device?", content: "Including this one. You will need to sign in again.", okText: "Sign out everywhere", okButtonProps: { danger: true }, onOk: () => logoutAll.mutateAsync() }) }}>
        <Button aria-label="More sign-out options" icon={<FiChevronDown />} loading={logoutAll.isPending} />
      </Dropdown>
    </Space.Compact></div>
    <Table<Session> rowKey="id" size="small" loading={query.isLoading} dataSource={sessions} pagination={false} scroll={{ x: 640 }} columns={[
      { title: "Device", render: (_, s) => <span>{device(s.userAgent)} {s.current && <Tag color="green">This device</Tag>}</span> },
      { title: "IP address", dataIndex: "ip", render: (v) => v || "—" },
      { title: "Signed in", dataIndex: "createdAt", render: (v) => dateLabel(v, true) },
      { title: "Last active", dataIndex: "lastUsedAt", render: (v, s) => (s.current ? "Now" : dateLabel(v, true)) },
      { title: "", width: 110, render: (_, s) => !s.current && <Popconfirm title="Sign out this device?" description="It will have to sign in again." okText="Sign out" onConfirm={() => revoke.mutate(s.id)}><Button size="small" danger loading={revoke.isPending && revoke.variables === s.id}>Sign out</Button></Popconfirm> },
    ]} />
  </article>;
}

const useSessions = () => useQuery({ queryKey: ["sessions"], queryFn: accountApi.sessions });

export default function Settings() {
  const user = useSelector((s: RootState) => s.auth_slice.value);
  const profile = useQuery({ queryKey: ["my-profile"], queryFn: accountApi.profile });
  const sessions = useSessions();
  const p = profile.data; const devices = sessions.data?.length;
  const role = user.staffRole?.name ?? (user.role === "superadmin" ? "Super admin" : user.role === "vendor" ? "Seller" : user.role === "staff" ? "Staff" : "Admin");
  return <div className="modern-page operations-page settings-page">
    <PageHero kicker="Your account" title="Settings" description="Your profile, how you sign in, alerts on this device, and where you're signed in." />
    <section className="account-overview">
      <div className="account-identity">
        <Avatar size={50} shape="square" src={p?.avatarUrl ?? user.avatarUrl} className="account-avatar">{(user.name || user.email || "A")[0]!.toUpperCase()}</Avatar>
        <div><small>{role}</small><h3>{user.name || "Your account"}</h3><p>{user.email}{p?.createdAt ? ` · member since ${dateLabel(p.createdAt)}` : ""}</p></div>
      </div>
      <div className="account-security-state">
        <span className={user.mfaEnabled ? "secure" : "warning"}>{user.mfaEnabled ? <FiCheckCircle /> : <FiShield />}<strong>{user.mfaEnabled ? "Two-factor on" : "Two-factor off"}</strong></span>
        {p && <span className={p.emailVerifiedAt ? "secure" : "warning"}><FiMail /><strong>{p.emailVerifiedAt ? "Email verified" : "Email not verified"}</strong></span>}
        {p && <span><FiLock /><strong>{p.passwordChangedAt ? `Password changed ${dateLabel(p.passwordChangedAt)}` : "Password never changed"}</strong></span>}
        {devices !== undefined && <span><FiMonitor /><strong>{devices} device{devices === 1 ? "" : "s"} signed in</strong></span>}
      </div>
    </section>
    {!user.mfaEnabled && <Alert className="page-alert" type="warning" showIcon message="Protect your account with two-factor sign-in" description="Without it, anyone who learns your password can sign in. It is also required for finance and payouts." />}
    <section className="dashboard-grid"><ProfileCard profile={p} /><PasswordCard changedAt={p?.passwordChangedAt} /></section>
    <section className="dashboard-grid"><TwoFactorCard /><PushCard /></section>
    <SessionsCard query={sessions} />
  </div>;
}

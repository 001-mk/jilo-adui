import { useState } from "react";
import { useSelector } from "react-redux";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Avatar, Button, Empty, Form, Input, Modal, Popconfirm, Select, Space, Table, Tag, Tooltip, message } from "../../ui";
import { FiCheck, FiMail, FiPlus, FiTrash2, FiUsers } from "react-icons/fi";
import { dateLabel } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { storeTeamApi, type StoreMember, type StoreRoleInfo } from "../../api/commerce";
import { PageHero, QueryView } from "../../components/ui";
import type { RootState } from "../../types/auth";

const MAX_TEAM = 20;
type Role = StoreMember["role"];
/** Shown until the roles load; the API sends the exact permission lists. */
const FALLBACK: Record<Role, string> = {
  manager: "Everything except payouts, the bank account and the team",
  catalog: "Products, customer questions, chat, reviews and analytics",
  fulfilment: "Orders, shipping, returns, customer questions, chat and support",
};
const fullName = (m: Pick<StoreMember, "firstName" | "lastName">) => [m.firstName, m.lastName].filter(Boolean).join(" ");

/** Store owner invites staff. Payouts, bank details and the team itself stay with the owner. */
export default function StoreTeam() {
  const client = useQueryClient(); const [form] = Form.useForm<{ firstName: string; email: string; role: Role }>(); const [open, setOpen] = useState(false);
  const me = useSelector((s: RootState) => s.auth_slice.value);
  const team = useQuery({ queryKey: ["store-team"], queryFn: storeTeamApi.list });
  const roles = useQuery({ queryKey: ["store-roles"], queryFn: storeTeamApi.roles, staleTime: 60 * 60_000 });
  const roleInfo = (r: Role) => roles.data?.find((x) => x.key === r);
  const roleLabel = (r: Role) => roleInfo(r)?.label ?? r[0]!.toUpperCase() + r.slice(1);
  const summary = (r: Role) => FALLBACK[r];
  const refresh = () => client.invalidateQueries({ queryKey: ["store-team"] });
  const onError = (e: unknown) => message.error(getAuthError(e));
  const invite = useMutation({ mutationFn: storeTeamApi.invite, onSuccess: (_, v) => { message.success(`Invitation sent to ${v.email}. The link works for 72 hours.`); form.resetFields(); setOpen(false); void refresh(); }, onError });
  const setRole = useMutation({ mutationFn: ({ id, role }: { id: string; role: Role }) => storeTeamApi.setRole(id, role), onSuccess: () => { message.success("Role updated. It applies on their next page load."); void refresh(); }, onError });
  const resend = useMutation({ mutationFn: storeTeamApi.resend, onSuccess: () => { message.success("New invitation sent. The earlier link no longer works."); void refresh(); }, onError });
  const remove = useMutation({ mutationFn: storeTeamApi.remove, onSuccess: () => { message.success("Removed and signed out"); void refresh(); }, onError });
  const members = team.data ?? [];
  const full = members.length >= MAX_TEAM;
  const now = Date.now();
  const expired = (m: StoreMember) => !m.joined && m.inviteExpiresAt && new Date(m.inviteExpiresAt).getTime() < now;
  const changeRole = (m: StoreMember, role: Role) => Modal.confirm({
    title: `Make ${m.firstName} a ${roleLabel(role)}?`,
    content: <span>{roleInfo(role) ? <>They will be able to: {roleInfo(role)!.permissions.map((p) => p.label).join("; ")}.</> : summary(role)}</span>,
    okText: "Change role", onOk: () => setRole.mutateAsync({ id: m.id, role }),
  });

  return <div className="modern-page">
    <PageHero kicker="Seller Hub" title="Store team" description="Invite people to help run your store. Each person signs in with their own account, so the activity log shows who did what.">
      <Tooltip title={full ? `A store can have up to ${MAX_TEAM} team members` : undefined}><Button type="primary" icon={<FiPlus />} disabled={full} onClick={() => setOpen(true)}>Invite someone</Button></Tooltip>
    </PageHero>
    <Alert className="page-alert" type="info" showIcon message="Only you, the owner, can request payouts, change the bank account and manage the team." />
    {members.some(expired) && <Alert className="page-alert" type="warning" showIcon message="Some invitations have expired" description="Invitation links work for 72 hours. Send a new one with “Resend invitation”." />}
    <article className="panel directory-panel">
      <div className="table-toolbar wrap"><span className="modal-copy"><FiUsers /> {members.length} of {MAX_TEAM} team members</span></div>
      <div className="team-owner"><div className="person-cell"><Avatar src={me.avatarUrl}>{(me.name || me.email || "Y")[0]!.toUpperCase()}</Avatar><span><strong>{me.name || "You"} <Tag color="gold">Owner</Tag></strong><small>{me.email}</small></span></div><small className="modal-copy">Full access, including payouts, the bank account and the team.</small></div>
      <QueryView query={team} label="team">
        <Table<StoreMember> rowKey="id" dataSource={members} pagination={false} scroll={{ x: 760 }}
          locale={{ emptyText: <Empty description={<span>No one else yet. Invite someone to pack orders or manage products.</span>} /> }}
          columns={[
            { title: "Person", render: (_, m) => <div className="person-cell"><Avatar>{m.firstName[0]?.toUpperCase()}</Avatar><span><strong>{fullName(m)}</strong><small>{m.email}</small></span></div> },
            { title: "Role", width: 210, render: (_, m) => <Select size="small" style={{ width: 190 }} value={m.role} aria-label={`Role of ${m.firstName}`}
              options={(roles.data ?? (Object.keys(FALLBACK) as Role[]).map((k) => ({ key: k, label: roleLabel(k) }) as StoreRoleInfo)).map((r) => ({ value: r.key, label: r.label }))}
              onChange={(role: Role) => { if (role !== m.role) changeRole(m, role); }} /> },
            { title: "Status", width: 230, render: (_, m) => m.joined
              ? <span><Tag color="green"><FiCheck /> Active</Tag><br /><small className="modal-copy">{m.lastLoginAt ? `Last signed in ${dateLabel(m.lastLoginAt, true)}` : "Hasn't signed in yet"}</small></span>
              : expired(m) ? <span><Tag color="red">Invitation expired</Tag><br /><small className="modal-copy">Sent {m.invitedAt ? dateLabel(m.invitedAt) : dateLabel(m.createdAt)}</small></span>
              : <span><Tag color="orange">Invited</Tag><br /><small className="modal-copy">{m.inviteExpiresAt ? `Link works until ${dateLabel(m.inviteExpiresAt, true)}` : `Sent ${dateLabel(m.createdAt)}`}</small></span> },
            { title: "", width: 200, render: (_, m) => <Space>
              {!m.joined && <Button size="small" icon={<FiMail />} loading={resend.isPending && resend.variables === m.id} onClick={() => resend.mutate(m.id)}>Resend invitation</Button>}
              <Popconfirm title={`Remove ${m.firstName} from your store?`} description="They're signed out at once and can no longer open your Seller Hub." okText="Remove" okButtonProps={{ danger: true }} onConfirm={() => remove.mutate(m.id)}><Button size="small" danger icon={<FiTrash2 />} aria-label={`Remove ${m.firstName}`} /></Popconfirm>
            </Space> },
          ]} />
      </QueryView>
    </article>
    <article className="panel">
      <div className="panel-heading"><div><span>Roles</span><h3>What each role can do</h3></div></div>
      <div className="team-roles">
        {(roles.data ?? []).map((r) => <div key={r.key} className="team-role"><strong>{r.label}</strong><ul>{r.permissions.map((p) => <li key={p.key}>{p.label}</li>)}</ul></div>)}
        <div className="team-role owner"><strong>Owner (you)</strong><ul><li>Everything above</li><li>Request payouts and change the bank account</li><li>Invite and manage the store team</li></ul></div>
      </div>
    </article>
    <Modal open={open} title="Invite to your store" okText="Send invitation" confirmLoading={invite.isPending} onOk={() => form.submit()} onCancel={() => setOpen(false)} forceRender>
      <Form form={form} layout="vertical" requiredMark={false} initialValues={{ role: "fulfilment" }} onFinish={(v) => invite.mutate({ ...v, firstName: v.firstName.trim(), email: v.email.trim() })}>
        <Form.Item name="firstName" label="First name" rules={[{ required: true, whitespace: true, max: 80 }]}><Input autoComplete="off" /></Form.Item>
        <Form.Item name="email" label="Work email" extra="They get an email to choose a password (valid for 72 hours). Use an address that isn't already a shopper account here." rules={[{ required: true, type: "email", message: "Enter a valid email" },
          { validator: async (_, v?: string) => { if (v && members.some((m) => m.email.toLowerCase() === v.trim().toLowerCase())) throw new Error("Already on your team"); if (v && me.email && v.trim().toLowerCase() === me.email.toLowerCase()) throw new Error("That's your own email"); } }]}><Input inputMode="email" autoComplete="off" /></Form.Item>
        <Form.Item name="role" label="Role" extra={<RoleHint form={form} roles={roles.data} />}><Select options={(Object.keys(FALLBACK) as Role[]).map((k) => ({ value: k, label: roleLabel(k) }))} /></Form.Item>
      </Form>
    </Modal>
  </div>;
}

/** What the role picked in the invite form allows. */
function RoleHint({ form, roles }: { form: ReturnType<typeof Form.useForm<{ firstName: string; email: string; role: Role }>>[0]; roles?: StoreRoleInfo[] }) {
  const role = Form.useWatch("role", form) as Role | undefined;
  if (!role) return null;
  const r = roles?.find((x) => x.key === role);
  return <span>{r ? r.permissions.map((p) => p.label).join(" · ") : FALLBACK[role]}</span>;
}

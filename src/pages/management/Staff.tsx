import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Avatar, Button, Checkbox, Form, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tabs, Tag, Tooltip, message } from "../../ui";
import { FiEdit2, FiLock, FiPlus, FiShield, FiTrash2 } from "react-icons/fi";
import { useSelector } from "react-redux";
import { marketplaceApi } from "../../api/marketplace";
import { dateLabel } from "../../api/admin";
import { getAuthError } from "../../api/auth";
import { accessApi, type StaffMember, type StaffRole } from "../../api/commerce";
import type { RootState } from "../../types/auth";
import { PageHero, QueryView } from "../../components/ui";
import { useCan } from "../../components/roles";

const SUPER_ADMIN_ROLE = "00000000-0000-4000-a000-000000000001";
/** Groups for the permission picker: the part before the dot. */
const GROUP_LABELS: Record<string, string> = {
  dashboard: "Overview", analytics: "Overview", vendors: "Sellers", products: "Catalog", categories: "Catalog", orders: "Orders", refunds: "Orders", returns: "Returns",
  customers: "Customers", finance: "Finance", payouts: "Finance", adjustments: "Finance", tax: "Finance", coupons: "Promotions & content", content: "Promotions & content",
  enquiries: "Support", email: "Support", staff: "Platform", roles: "Platform", audit: "Platform", platform: "Platform",
};

/** Staff accounts and the roles (permission bundles) they get. Super Admin defines roles; the API enforces them. */
export default function Staff() {
  const canStaff = useCan("staff.manage"); const canRoles = useCan("roles.manage");
  return <div className="modern-page">
    <PageHero kicker="Platform" title="Team & roles" description="Who works on the marketplace and exactly what each person can do. Changes apply within 30 seconds." />
    <Tabs items={[
      ...(canStaff ? [{ key: "people", label: "People", children: <People /> }] : []),
      ...(canRoles || canStaff ? [{ key: "roles", label: "Roles", children: <Roles editable={canRoles} /> }] : []),
    ]} />
  </div>;
}

function People() {
  const client = useQueryClient(); const [form] = Form.useForm(); const [open, setOpen] = useState(false);
  const me = useSelector((s: RootState) => s.auth_slice.value); const iAmSuper = me.role === "superadmin";
  const staff = useQuery({ queryKey: ["access-staff"], queryFn: accessApi.staff });
  const roles = useQuery({ queryKey: ["access-roles"], queryFn: accessApi.roles });
  const refresh = () => ["access-staff", "access-roles"].forEach((k) => client.invalidateQueries({ queryKey: [k] }));
  const onError = (e: unknown) => message.error(getAuthError(e));
  const create = useMutation({ mutationFn: accessApi.createStaff, onSuccess: () => { message.success("Team member added"); form.resetFields(); setOpen(false); refresh(); }, onError });
  const assign = useMutation({ mutationFn: ({ id, roleId }: { id: string; roleId: string }) => accessApi.assign(id, roleId), onSuccess: () => { message.success("Role updated"); refresh(); }, onError });
  const status = useMutation({ mutationFn: ({ id, active }: { id: string; active: boolean }) => marketplaceApi.setUserStatus(id, active ? "active" : "suspended"), onSuccess: refresh, onError });
  const roleOptions = (roles.data ?? []).filter((r) => iAmSuper || r.id !== SUPER_ADMIN_ROLE).map((r) => ({ value: r.id, label: r.name }));
  const roleName = (id: string | null) => roles.data?.find((r) => r.id === id)?.name ?? "—";

  return <article className="panel directory-panel">
    <div className="table-toolbar wrap"><span className="modal-copy">{staff.data?.length ?? 0} staff accounts</span><Button type="primary" icon={<FiPlus />} onClick={() => setOpen(true)}>Add team member</Button></div>
    <QueryView query={staff} label="staff">
      <Table<StaffMember> rowKey="id" dataSource={staff.data} loading={staff.isFetching} pagination={false} scroll={{ x: 760 }} columns={[
        { title: "Person", render: (_, u) => <div className="person-cell"><Avatar>{u.firstName[0]}</Avatar><span><strong>{u.firstName} {u.lastName ?? ""}</strong><small>{u.email}</small></span></div> },
        { title: "Role", width: 220, render: (_, u) => u.id === me._id ? <Tag color="purple">{roleName(u.staffRoleId)} (you)</Tag>
          : (u.staffRoleId === SUPER_ADMIN_ROLE && !iAmSuper) ? <Tag color="purple">Super Admin</Tag>
          : <Select size="small" style={{ width: 200 }} value={u.staffRoleId ?? undefined} options={roleOptions} loading={assign.isPending && assign.variables?.id === u.id} onChange={(roleId) => assign.mutate({ id: u.id, roleId })} /> },
        { title: "2FA", width: 70, render: (_, u) => u.mfaEnabledAt ? <Tooltip title="Two-factor sign-in is on"><FiShield /></Tooltip> : <Tag color="orange">Off</Tag> },
        { title: "Added", width: 110, render: (_, u) => dateLabel(u.createdAt) },
        { title: "Access", width: 90, render: (_, u) => <Switch size="small" checked={u.status === "active"} disabled={u.id === me._id} loading={status.isPending && status.variables?.id === u.id} onChange={(active) => status.mutate({ id: u.id, active })} /> },
      ]} />
    </QueryView>
    <Modal open={open} title="Add team member" okText="Create account" confirmLoading={create.isPending} onOk={() => form.submit()} onCancel={() => setOpen(false)} forceRender>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => create.mutate(v)}>
        <div className="form-grid">
          <Form.Item name="firstName" label="First name" rules={[{ required: true, max: 80 }]}><Input /></Form.Item>
          <Form.Item name="lastName" label="Last name" rules={[{ max: 80 }]}><Input /></Form.Item>
        </div>
        <Form.Item name="email" label="Work email" rules={[{ required: true, type: "email" }]}><Input /></Form.Item>
        <Form.Item name="staffRoleId" label="Role" rules={[{ required: true, message: "Choose a role" }]} extra="See the Roles tab for exactly what each role can do."><Select options={roleOptions} /></Form.Item>
        <Form.Item name="password" label="Temporary password" extra="Share it privately; ask them to change it and turn on two-factor sign-in." rules={[{ required: true, min: 10, max: 128 }]}><Input.Password autoComplete="new-password" /></Form.Item>
      </Form>
    </Modal>
  </article>;
}

function Roles({ editable }: { editable: boolean }) {
  const client = useQueryClient(); const [form] = Form.useForm(); const [editing, setEditing] = useState<StaffRole | "new" | null>(null);
  const roles = useQuery({ queryKey: ["access-roles"], queryFn: accessApi.roles });
  const catalog = useQuery({ queryKey: ["access-catalog"], queryFn: accessApi.catalog, staleTime: Infinity });
  const refresh = () => client.invalidateQueries({ queryKey: ["access-roles"] });
  const onError = (e: unknown) => message.error(getAuthError(e));
  const save = useMutation({
    mutationFn: (v: { name: string; description?: string; permissions: string[] }) => (editing && editing !== "new" ? accessApi.updateRole(editing.id, v) : accessApi.createRole(v)),
    onSuccess: () => { message.success("Role saved"); setEditing(null); refresh(); }, onError,
  });
  const remove = useMutation({ mutationFn: accessApi.deleteRole, onSuccess: () => { message.success("Role deleted"); refresh(); }, onError });
  const groups = useMemo(() => {
    const out = new Map<string, { key: string; label: string }[]>();
    for (const p of catalog.data?.platform ?? []) { const g = GROUP_LABELS[p.key.split(".")[0]!] ?? "Other"; out.set(g, [...(out.get(g) ?? []), p]); }
    return [...out.entries()];
  }, [catalog.data]);
  const label = (key: string) => catalog.data?.platform.find((p) => p.key === key)?.label ?? key;
  const open = (r: StaffRole | "new") => { setEditing(r); form.setFieldsValue(r === "new" ? { name: "", description: "", permissions: [] } : { name: r.name, description: r.description, permissions: r.permissions }); };
  const current = editing && editing !== "new" ? editing : null;
  const locked = current?.id === SUPER_ADMIN_ROLE;
  const title = current ? `Edit ${current.name}` : "New role";

  return <article className="panel directory-panel">
    <div className="table-toolbar wrap">
      <Alert type="info" showIcon message="Built-in roles can be edited (except Super Admin, which always has everything) but not deleted." />
      {editable && <Button type="primary" icon={<FiPlus />} onClick={() => open("new")}>New role</Button>}
    </div>
    <QueryView query={roles} label="roles">
      <Table<StaffRole> rowKey="id" dataSource={roles.data} pagination={false} scroll={{ x: 760 }} expandable={{ expandedRowRender: (r) => <Space size={[4, 6]} wrap>{r.permissions.map((p) => <Tag key={p}>{label(p)}</Tag>)}</Space> }} columns={[
        { title: "Role", render: (_, r) => <span><strong>{r.name}</strong> {r.isSystem && <Tag>{r.id === SUPER_ADMIN_ROLE ? <><FiLock /> Locked</> : "Built-in"}</Tag>}<br /><small className="modal-copy">{r.description}</small></span> },
        { title: "Permissions", width: 120, render: (_, r) => `${r.permissions.length} of ${catalog.data?.platform.length ?? "…"}` },
        { title: "People", width: 90, dataIndex: "members" },
        ...(editable ? [{ title: "", width: 110, render: (_: unknown, r: StaffRole) => <Space>
          <Button size="small" icon={<FiEdit2 />} disabled={r.id === SUPER_ADMIN_ROLE} onClick={() => open(r)} aria-label="Edit role" />
          {!r.isSystem && <Popconfirm title="Delete this role?" description={r.members ? "Move its people to another role first." : undefined} onConfirm={() => remove.mutate(r.id)}><Button size="small" danger icon={<FiTrash2 />} aria-label="Delete role" /></Popconfirm>}
        </Space> }] : []),
      ]} />
    </QueryView>
    <Modal width={760} open={Boolean(editing)} title={title} okText="Save role" okButtonProps={{ disabled: locked }} confirmLoading={save.isPending} onOk={() => form.submit()} onCancel={() => setEditing(null)} forceRender>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={(v) => save.mutate(v)}>
        <div className="form-grid">
          <Form.Item name="name" label="Name" rules={[{ required: true, min: 2, max: 60 }]}><Input placeholder="e.g. Payout clerk" /></Form.Item>
          <Form.Item name="description" label="What this role is for" rules={[{ max: 200 }]}><Input /></Form.Item>
        </div>
        <Form.Item name="permissions" label="Permissions">
          <Checkbox.Group style={{ width: "100%" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: 16 }}>
              {groups.map(([group, perms]) => <div key={group}><h4 style={{ margin: "0 0 6px" }}>{group}</h4>{perms.map((p) => <div key={p.key}><Checkbox value={p.key}>{p.label}</Checkbox></div>)}</div>)}
            </div>
          </Checkbox.Group>
        </Form.Item>
        <Alert type="warning" showIcon message="Sensitive" description="“Reveal bank and PAN details”, payouts and “Create staff accounts” give access to money and people. Grant them to as few roles as possible." />
      </Form>
    </Modal>
  </article>;
}

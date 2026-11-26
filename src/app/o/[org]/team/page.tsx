import { getCtx, tx, can, staffOnly } from '@/lib/server/ctx';
import { PERMISSIONS, permissionsFor, ROLE_LABEL, ROLES } from '@/lib/auth/rbac';
import { Avatar, Badge, Field, PageHeader, Panel, PanelHeader, timeAgo } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui-client';
import { ActionButton } from '../intelligence/ui';
import { changeRole, inviteMember, removeMember } from '../admin/actions';

export const metadata = { title: 'Team' };

export default async function TeamPage({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const d = await tx(ctx, async (q) => ({
    members: await q.query(`select u.id, u.name, u.email, u.title, u.avatar_hue, m.role, m.department, m.scope, (select max(created_at) from audit_log a where a.actor_id = u.id) as last_active
                              from memberships m join users u on u.id = m.user_id order by m.role, u.name`),
    activity: await q.query(`select a.summary, a.created_at, u.name, u.avatar_hue from audit_log a left join users u on u.id = a.actor_id where a.actor_id is not null order by a.created_at desc limit 14`),
    projects: await q.query(`select id, name from projects`),
  }));
  const admin = can(ctx, 'admin.manage');
  const pname = (id: string) => d.projects.find((p) => p.id === id)?.name ?? 'project';
  return (
    <>
      <PageHeader title="Team" sub={`${d.members.length} members in ${ctx.org.name}. Roles determine what each person can see and do; external collaborators only see the projects they’re assigned to.`} />
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          <Panel>
            <div className="divide-y divide-line">
              {d.members.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <Avatar name={m.name} hue={m.avatar_hue} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-medium">{m.name}{m.id === ctx.user.id && <span className="ml-1.5 text-2xs text-faint">you</span>}</div>
                    <div className="text-xs text-muted">{m.title} · {m.email}</div>
                    {m.role === 'collaborator' && <div className="mt-1 text-2xs text-warn">Scoped to: {(m.scope?.projectIds ?? []).map(pname).join(', ') || 'no projects'}</div>}
                  </div>
                  <div className="text-right text-2xs text-faint">{m.department}<br />{m.last_active ? `active ${timeAgo(m.last_active)}` : 'no activity'}</div>
                  {admin ? (
                    <ActionForm action={changeRole.bind(null, org, m.id)} success={false} className="flex items-center gap-1.5">
                      <select name="role" defaultValue={m.role} className="input h-7 w-44 py-0 text-xs">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
                      <Submit size="sm" variant="ghost">Save</Submit>
                    </ActionForm>
                  ) : <Badge>{ROLE_LABEL[m.role as keyof typeof ROLE_LABEL]}</Badge>}
                  {admin && m.id !== ctx.user.id && <ActionButton run={removeMember.bind(null, org, m.id)} variant="ghost">Remove</ActionButton>}
                </div>
              ))}
            </div>
          </Panel>
          <Panel className="overflow-x-auto">
            <PanelHeader title="Role permissions" />
            <table className="w-full min-w-[720px] text-xs">
              <thead><tr className="border-b border-line text-left text-2xs text-faint"><th className="px-4 py-2 font-medium">Permission</th>{ROLES.map((r) => <th key={r} className="px-1 text-center font-medium">{ROLE_LABEL[r].replace('Organisation ', 'Org ').replace('External ', '')}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {Object.entries(PERMISSIONS).map(([p, label]) => <tr key={p}><td className="px-4 py-1.5 text-muted">{label}</td>{ROLES.map((r) => <td key={r} className="text-center">{permissionsFor(r).includes(p as any) ? <span className="text-ok">●</span> : <span className="text-faint/40">·</span>}</td>)}</tr>)}
              </tbody>
            </table>
          </Panel>
        </div>
        <div className="space-y-5">
          {admin && (
            <Panel className="p-4">
              <div className="mb-3 text-[14px] font-semibold">Add a member</div>
              <ActionForm action={inviteMember.bind(null, org)} reset className="space-y-3">
                <Field label="Name"><input name="name" required className="input" /></Field>
                <Field label="Email"><input name="email" type="email" required className="input" /></Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Role"><select name="role" defaultValue="artist" className="input">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>
                  <Field label="Department"><input name="department" className="input" /></Field>
                </div>
                {process.env.CAST_AUTH_PROVIDER !== 'supabase' && <Field label="Initial password" hint="Email invitations need an email provider (roadmap). Share this securely."><input name="password" type="password" minLength={10} className="input" /></Field>}
                <div className="flex justify-end"><Submit>Add member</Submit></div>
              </ActionForm>
            </Panel>
          )}
          <Panel>
            <PanelHeader title="Team activity" />
            <div className="space-y-2.5 px-4 pb-4">
              {d.activity.map((a, i) => <div key={i} className="flex gap-2.5"><Avatar name={a.name} hue={a.avatar_hue} size={20} /><div className="min-w-0 flex-1 text-xs leading-5"><span className="font-medium">{a.name.split(' ')[0]}</span> <span className="text-muted">{a.summary}</span></div><span className="text-2xs text-faint">{timeAgo(a.created_at)}</span></div>)}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

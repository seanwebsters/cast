'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { json, systemTx } from '@/lib/db';
import { assertCan, getCtx, tx } from '@/lib/server/ctx';
import { act, str, strs } from '@/lib/server/action';
import { audit } from '@/lib/audit';
import { hashPassword } from '@/lib/auth/password';
import { ROLES } from '@/lib/auth/rbac';
import { PROVIDERS } from '@/lib/ai/gateway';
import type { ActionResult } from '@/components/ui-client';

export async function updateWorkspace(org: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'admin.manage');
    const name = str(fd, 'name');
    if (name.length < 2) return { ok: false, error: 'Workspace name is required.' };
    const accent = /^#[0-9a-f]{6}$/i.test(str(fd, 'accent')) ? str(fd, 'accent') : '#7C8CFF';
    const hue = Math.max(0, Math.min(360, Number(str(fd, 'logoHue')) || 205));
    await tx(ctx, async (q) => {
      await q.query(`update organisations set name = $2, branding = branding || $3::jsonb where id = $1`, [ctx.org.id, name, json({ accent, wordmark: str(fd, 'wordmark') || name, logoHue: hue })]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'org.update', summary: 'Updated workspace name and branding' });
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true, message: 'Workspace saved.' };
  });
}

export async function updateGovernance(org: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'admin.manage');
    const allowed = strs(fd, 'allowedProviders').filter((p) => PROVIDERS.some((x) => x.id === p));
    const patch = {
      retentionDays: Math.max(30, Math.min(3650, Number(str(fd, 'retentionDays')) || 365)),
      approvalSpendThresholdCents: Math.round(Math.max(0, Number(str(fd, 'threshold')) || 5) * 100),
      dataPolicy: str(fd, 'dataPolicy') === 'standard' ? 'standard' : 'no-training-only',
      embeddingModel: str(fd, 'embeddingModel') === 'live' ? 'live' : 'local',
      allowedProviders: fd.get('restrict') === 'on' ? allowed : [],
      features: { demoOutputs: fd.get('demoOutputs') === 'on', gameStudio: true, consumerStudio: true },
    };
    await tx(ctx, async (q) => {
      await q.query(`update organisations set settings = settings || $2::jsonb where id = $1`, [ctx.org.id, json(patch)]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'org.governance', summary: 'Updated governance settings', meta: patch });
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true, message: 'Governance settings saved. They apply to every request from now on.' };
  });
}

export async function setBudget(org: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'admin.billing');
    const dept = str(fd, 'department');
    if (!dept) return { ok: false, error: 'Department is required.' };
    const cents = Math.round(Math.max(0, Number(str(fd, 'limit')) || 0) * 100);
    await tx(ctx, async (q) => {
      await q.query(`insert into budgets(org_id, department, monthly_limit_cents, hard_stop) values ($1,$2,$3,$4) on conflict (org_id, department) do update set monthly_limit_cents = $3, hard_stop = $4`, [ctx.org.id, dept, cents, fd.get('hard_stop') === 'on']);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'budget.set', summary: `Set ${dept} AI budget to $${(cents / 100).toFixed(0)}/month${fd.get('hard_stop') === 'on' ? ' (hard stop)' : ''}` });
    });
    revalidatePath(`/o/${org}/usage`);
    return { ok: true, message: 'Budget saved.' };
  });
}

export async function setPlan(org: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'admin.billing');
    const plan = z.enum(['enterprise_trial', 'enterprise', 'enterprise_plus', 'white_label']).parse(str(fd, 'plan'));
    await tx(ctx, async (q) => {
      await q.query(`update organisations set plan = $2 where id = $1`, [ctx.org.id, plan]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'org.plan', summary: `Changed subscription configuration to ${plan}` });
    });
    revalidatePath(`/o/${org}/admin`);
    return { ok: true, message: 'Subscription configuration saved. No payment was taken: billing is not connected in this build.' };
  });
}

export async function inviteMember(org: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'admin.manage');
    const d = z.object({ email: z.string().trim().toLowerCase().email('Enter a valid email'), name: z.string().min(2, 'Name is required'), role: z.enum(ROLES), department: z.string() })
      .parse({ email: str(fd, 'email'), name: str(fd, 'name'), role: str(fd, 'role'), department: str(fd, 'department') });
    const password = str(fd, 'password');
    const supabase = process.env.CAST_AUTH_PROVIDER === 'supabase';
    if (!supabase && password.length < 10) return { ok: false, error: 'Set an initial password of at least 10 characters (email delivery is not configured).' };
    const hash = supabase ? null : await hashPassword(password);
    // users are global identities: create or reuse via the system connection, then add membership in-tenant
    const userId = await systemTx(async (q) => {
      const u = await q.one(`select id from users where email = $1`, [d.email]);
      if (u) return u.id as string;
      return (await q.one(`insert into users(email, name, password_hash, avatar_hue) values ($1,$2,$3,$4) returning id`, [d.email, d.name, hash, Math.floor(Math.random() * 360)])).id as string;
    });
    await tx(ctx, async (q) => {
      if (await q.one(`select 1 from memberships where user_id = $1`, [userId])) throw new Error('That person is already a member of this workspace.');
      await q.query(`insert into memberships(org_id, user_id, role, department) values ($1,$2,$3,$4)`, [ctx.org.id, userId, d.role, d.department || null]);
      await q.query(`insert into invitations(org_id, email, role, invited_by, status) values ($1,$2,$3,$4,'accepted')`, [ctx.org.id, d.email, d.role, ctx.user.id]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'member.add', targetType: 'user', targetId: userId, summary: `Added ${d.name} as ${d.role.replace('_', ' ')}` });
    });
    revalidatePath(`/o/${org}/team`);
    return { ok: true, message: `${d.name} added. ${supabase ? 'They sign in with their Supabase account.' : 'Share the initial password securely; they should change it on first sign-in.'}` };
  });
}

export async function changeRole(org: string, userId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'admin.manage');
    const role = z.enum(ROLES).parse(str(fd, 'role'));
    await tx(ctx, async (q) => {
      if (userId === ctx.user.id && role !== 'org_admin') {
        const admins = await q.one(`select count(*)::int as n from memberships where role = 'org_admin'`);
        if (admins.n <= 1) throw new Error('You are the only organisation admin. Promote someone else first.');
      }
      await q.query(`update memberships set role = $2, department = coalesce(nullif($3,''), department) where user_id = $1`, [userId, role, str(fd, 'department')]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'member.role', targetType: 'user', targetId: userId, summary: `Changed role to ${role.replace('_', ' ')}` });
    });
    revalidatePath(`/o/${org}/team`);
    return { ok: true, message: 'Role updated.' };
  });
}

export async function removeMember(org: string, userId: string): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'admin.manage');
    if (userId === ctx.user.id) return { ok: false, error: 'You can’t remove yourself.' };
    await tx(ctx, async (q) => {
      await q.query(`delete from memberships where user_id = $1`, [userId]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'member.remove', targetType: 'user', targetId: userId, summary: 'Removed a member from the workspace' });
    });
    await systemTx((q) => q.query(`delete from sessions where user_id = $1 and not exists (select 1 from memberships where user_id = $1)`, [userId]));
    revalidatePath(`/o/${org}/team`);
    return { ok: true };
  });
}

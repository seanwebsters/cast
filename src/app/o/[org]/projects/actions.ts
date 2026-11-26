'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { isUuid } from '@/lib/db';
import { assertCan, getCtx, tx } from '@/lib/server/ctx';
import { act, str, strs } from '@/lib/server/action';
import { audit } from '@/lib/audit';
import type { ActionResult } from '@/components/ui-client';

const dollars = (s: string) => Math.round(Math.max(0, Number(s.replace(/[^0-9.]/g, '') || 0)) * 100);

export async function createProject(org: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'project.edit');
    const d = z.object({ name: z.string().min(2, 'Name the project').max(120), module: z.enum(['film', 'game', 'social', 'audio', 'consumer']) }).parse({ name: str(fd, 'name'), module: str(fd, 'module') });
    const id = await tx(ctx, async (q) => {
      const ipId = str(fd, 'ip_id') || (await q.one(`select id from ips order by created_at limit 1`))?.id || null;
      const cover = (await q.one(`select cover_url from ips where id = $1`, [ipId]))?.cover_url ?? null;
      const p = await q.one(
        `insert into projects(org_id, ip_id, name, module, format, description, department, budget_cents, due_date, release_date, lead_id, character_ids, cover_url, status)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'concept') returning id`,
        [ctx.org.id, ipId, d.name, d.module, str(fd, 'format') || null, str(fd, 'description') || null, str(fd, 'department') || ctx.department, dollars(str(fd, 'budget')),
          str(fd, 'due_date') || null, str(fd, 'release_date') || null, ctx.user.id, strs(fd, 'character_ids').filter(isUuid), cover],
      );
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'project.create', targetType: 'project', targetId: p.id, summary: `Created project “${d.name}”` });
      return p.id;
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true, redirect: `/o/${org}/projects/${id}` };
  });
}

export async function updateProject(org: string, id: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'project.edit');
    const status = z.enum(['concept', 'development', 'production', 'review', 'released', 'paused']).parse(str(fd, 'status'));
    const progress = Math.max(0, Math.min(100, Number(str(fd, 'progress')) || 0));
    await tx(ctx, async (q) => {
      const before = await q.one(`select name, status, progress from projects where id = $1`, [id]);
      if (status === 'released' && before.status !== 'released') throw new Error('Releasing a project is a publishing action: request approval from the project page instead.');
      await q.query(`update projects set status = $2, progress = $3, due_date = $4, release_date = $5, budget_cents = $6, description = $7, updated_at = now() where id = $1`, [
        id, status, progress, str(fd, 'due_date') || null, str(fd, 'release_date') || null, dollars(str(fd, 'budget')), str(fd, 'description') || null,
      ]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'project.update', targetType: 'project', targetId: id, summary: `Updated “${before.name}”: ${before.status} → ${status}, ${before.progress}% → ${progress}%` });
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true, message: 'Project updated.' };
  });
}

export async function requestRelease(org: string, id: string): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'project.edit');
    await tx(ctx, async (q) => {
      const p = await q.one(`select name, cover_url from projects where id = $1`, [id]);
      if (await q.one(`select 1 from approvals where subject_id = $1 and kind = 'publish' and status = 'pending'`, [id])) throw new Error('A release approval is already pending.');
      await q.query(`insert into approvals(org_id, kind, subject_type, subject_id, title, detail, thumb_url, requested_by, required_role) values ($1,'publish','project',$2,$3,$4,$5,$6,'creative_director')`, [
        ctx.org.id, id, `Release “${p.name}”`, 'Marks the project released and publishes its final assets. Requires creative director sign-off.', p.cover_url, ctx.user.id,
      ]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'approval.request', targetType: 'project', targetId: id, summary: `Requested release approval for “${p.name}”` });
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true, message: 'Release approval requested.' };
  });
}

export async function addTask(org: string, projectId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'project.edit');
    const title = str(fd, 'title');
    if (!title) return { ok: false, error: 'Task needs a title.' };
    await tx(ctx, (q) => q.query(`insert into project_tasks(org_id, project_id, title, assignee_id, due_date, position) values ($1,$2,$3,$4,$5,(select coalesce(max(position),0)+1 from project_tasks where project_id = $2))`, [
      ctx.org.id, projectId, title.slice(0, 200), str(fd, 'assignee_id') || null, str(fd, 'due_date') || null,
    ]));
    revalidatePath(`/o/${org}/projects/${projectId}`);
    return { ok: true };
  });
}

export async function moveTask(org: string, projectId: string, taskId: string, stage: string) {
  const ctx = await getCtx(org);
  if (ctx.role === 'viewer') return;
  if (!['todo', 'in_progress', 'review', 'done'].includes(stage)) return;
  await tx(ctx, async (q) => {
    const t = await q.one(`update project_tasks set stage = $2 where id = $1 returning title`, [taskId, stage]);
    if (t) await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'task.move', targetType: 'task', targetId: taskId, summary: `Moved “${t.title}” to ${stage.replace('_', ' ')}` });
  });
  revalidatePath(`/o/${org}/projects/${projectId}`);
}

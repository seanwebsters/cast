'use server';
import { revalidatePath } from 'next/cache';
import { isUuid, json } from '@/lib/db';
import { assertCan, getCtx, tx, type Ctx } from '@/lib/server/ctx';
import { act, str, strs } from '@/lib/server/action';
import { audit } from '@/lib/audit';
import { cancelRun, launchRun, regenerateStep, validateGraph } from '@/lib/workflows/engine';
import type { WfGraph } from '@/lib/workflows/types';
import type { ActionResult } from '@/components/ui-client';

const gw = (ctx: Ctx) => ({ orgId: ctx.org.id, userId: ctx.user.id, department: ctx.department, allowedProviders: ctx.org.settings.allowedProviders, approvalThresholdCents: ctx.org.settings.approvalSpendThresholdCents });

export async function saveGraph(org: string, workflowId: string, graphJson: string): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'workflow.edit');
    const graph = JSON.parse(graphJson) as WfGraph;
    if (!Array.isArray(graph.nodes) || !Array.isArray(graph.edges) || graph.nodes.length > 60) return { ok: false, error: 'Invalid workflow graph.' };
    const errs = validateGraph(graph);
    if (errs.length) return { ok: false, error: errs.join(' ') };
    await tx(ctx, async (q) => {
      await q.query(`update workflows set graph = $2::jsonb, updated_at = now() where id = $1`, [workflowId, json(graph)]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'workflow.update', targetType: 'workflow', targetId: workflowId, summary: `Saved workflow graph (${graph.nodes.length} stages)` });
    });
    revalidatePath(`/o/${org}/workflows/${workflowId}`);
    return { ok: true, message: 'Saved' };
  });
}

export async function createWorkflow(org: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'workflow.edit');
    const name = str(fd, 'name');
    if (!name) return { ok: false, error: 'Name the workflow.' };
    const from = str(fd, 'from');
    const id = await tx(ctx, async (q) => {
      const src = isUuid(from) ? await q.one(`select graph, ip_id, description from workflows where id = $1`, [from]) : null;
      const graph = src?.graph ?? { nodes: [{ id: 'brief', type: 'brief', label: 'Creative brief', x: 40, y: 160, config: {} }], edges: [] };
      const w = await q.one(`insert into workflows(org_id, ip_id, name, description, graph, is_template, created_by) values ($1,$2,$3,$4,$5::jsonb,$6,$7) returning id`, [
        ctx.org.id, src?.ip_id ?? null, name, str(fd, 'description') || src?.description || null, json(graph), fd.get('is_template') === 'on', ctx.user.id,
      ]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'workflow.create', targetType: 'workflow', targetId: w.id, summary: `Created workflow “${name}”` });
      return w.id;
    });
    return { ok: true, redirect: `/o/${org}/workflows/${id}` };
  });
}

export async function launch(org: string, workflowId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'workflow.run');
    const brief = str(fd, 'brief');
    if (brief.length < 8) return { ok: false, error: 'Write a brief of at least a sentence.' };
    const ipId = str(fd, 'ip_id');
    const r = await launchRun(gw(ctx), workflowId, {
      brief: brief.slice(0, 4000), ipId: isUuid(ipId) ? ipId : null, characterIds: strs(fd, 'character_ids').filter(isUuid), projectId: isUuid(str(fd, 'project_id')) ? str(fd, 'project_id') : null,
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true, redirect: `/o/${org}/workflows/runs/${r.runId}` };
  });
}

export async function regenerate(org: string, runId: string, nodeId: string): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'workflow.run');
    await tx(ctx, (q) => regenerateStep(q, ctx.org.id, ctx.user.id, runId, nodeId));
    revalidatePath(`/o/${org}/workflows/runs/${runId}`);
    return { ok: true, message: 'Regenerating this stage and everything downstream.' };
  });
}

export async function cancel(org: string, runId: string): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'workflow.run');
    await tx(ctx, (q) => cancelRun(q, ctx.org.id, ctx.user.id, runId));
    revalidatePath(`/o/${org}/workflows/runs/${runId}`);
    return { ok: true };
  });
}

'use server';
import { revalidatePath } from 'next/cache';
import { isUuid, json } from '@/lib/db';
import { assertCan, getCtx, tx } from '@/lib/server/ctx';
import { act, str } from '@/lib/server/action';
import { audit } from '@/lib/audit';
import { plan } from '@/lib/services/intelligence';
import { reviewConsistency } from '@/lib/services/consistency';
import type { ActionResult } from '@/components/ui-client';

export async function ask(org: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'knowledge.view');
    const request = str(fd, 'q').slice(0, 2000);
    if (request.length < 4) return { ok: false, error: 'Describe what you’d like to make.' };
    const ipId = isUuid(str(fd, 'ip_id')) ? str(fd, 'ip_id') : null;
    let convId = isUuid(str(fd, 'conversation_id')) ? str(fd, 'conversation_id') : null;
    const g = { orgId: ctx.org.id, userId: ctx.user.id, ipId, department: ctx.department, allowedProviders: ctx.org.settings.allowedProviders };
    const r = await plan(g, request, ipId);
    const refs = [
      ...r.ctx.rules.map((x) => ({ type: 'rule', title: x.rule, severity: x.severity })),
      ...r.ctx.characters.map((c) => ({ type: 'character', id: c.id, title: c.name })),
      ...r.ctx.retrieved.map((k) => ({ type: 'knowledge', id: k.docId, title: k.title, score: k.score })),
    ];
    convId = await tx(ctx, async (q) => {
      if (!convId) convId = (await q.one(`insert into conversations(org_id, user_id, ip_id, title) values ($1,$2,$3,$4) returning id`, [ctx.org.id, ctx.user.id, ipId, request.slice(0, 80)])).id;
      await q.query(`insert into messages(org_id, conversation_id, role, content) values ($1,$2,'user',$3)`, [ctx.org.id, convId, request]);
      await q.query(`insert into messages(org_id, conversation_id, role, content, plan, refs, live) values ($1,$2,'assistant',$3,$4::jsonb,$5::jsonb,$6)`, [ctx.org.id, convId, r.plan.answer, json({ ...r.plan, model: r.model }), json(refs), r.live]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'intelligence.plan', targetType: 'conversation', targetId: convId, summary: `Asked Intelligence: “${request.slice(0, 80)}”` });
      return convId;
    });
    revalidatePath(`/o/${org}/intelligence`);
    return { ok: true, redirect: `/o/${org}/intelligence?c=${convId}` };
  });
}

export async function createProjectFromPlan(org: string, messageId: string): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'project.edit');
    const id = await tx(ctx, async (q) => {
      const m = await q.one(`select m.plan, c.ip_id from messages m join conversations c on c.id = m.conversation_id where m.id = $1`, [messageId]);
      const np = m?.plan?.newProject;
      if (!np?.name) throw new Error('This plan has no project proposal.');
      const module = ['film', 'game', 'social', 'audio', 'consumer'].includes(np.module) ? np.module : 'film';
      const ip = m.ip_id ?? (await q.one(`select id from ips order by created_at limit 1`))?.id;
      const cover = (await q.one(`select cover_url from ips where id = $1`, [ip]))?.cover_url;
      const p = await q.one(`insert into projects(org_id, ip_id, name, module, description, status, lead_id, character_ids, cover_url, department) values ($1,$2,$3,$4,$5,'concept',$6,$7,$8,$9) returning id`, [
        ctx.org.id, ip, np.name.slice(0, 120), module, m.plan.summary, ctx.user.id, (m.plan.characterIds ?? []).filter(isUuid), cover, ctx.department,
      ]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'project.create', targetType: 'project', targetId: p.id, summary: `Created project “${np.name}” from an Intelligence plan` });
      return p.id;
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true, redirect: `/o/${org}/projects/${id}` };
  });
}

/** Batch consistency review of the latest assets in review (bounded; each call is a small vision request). */
export async function reviewLatest(org: string): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'generate');
    const items = await tx(ctx, (q) =>
      q.query(`select distinct on (a.id) a.id, ac.character_id, a.ip_id from assets a join asset_characters ac on ac.asset_id = a.id where a.kind = 'image' and a.status in ('in_review','draft') order by a.id, a.created_at desc limit 6`),
    );
    const out: string[] = [];
    for (const it of items) {
      const r = await reviewConsistency({ orgId: ctx.org.id, userId: ctx.user.id, ipId: it.ip_id, department: ctx.department, allowedProviders: ctx.org.settings.allowedProviders }, it.id, it.character_id);
      out.push(r.verdict);
    }
    revalidatePath(`/o/${org}`, 'layout');
    const fails = out.filter((v) => v === 'fail').length;
    return { ok: true, message: out[0] === 'unavailable' ? 'No vision model connected; reviews recorded as unavailable.' : `Reviewed ${out.length} assets: ${out.filter((v) => v === 'pass').length} pass, ${out.filter((v) => v === 'review').length} need a look, ${fails} fail. See each asset’s approval history.` };
  });
}

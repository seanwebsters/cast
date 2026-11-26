'use server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { json } from '@/lib/db';
import { assertCan, getCtx, tx } from '@/lib/server/ctx';
import { act, str } from '@/lib/server/action';
import { audit } from '@/lib/audit';
import { enqueue } from '@/lib/jobs/queue';
import { indexDoc, retrieve } from '@/lib/knowledge';
import { BIBLE_SECTIONS } from '@/lib/services/knowledge';
import { createAsset } from '@/lib/services/assets';
import { kindFromMime } from '@/lib/storage';
import type { ActionResult } from '@/components/ui-client';

const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'ip';
/** Organisations choose local (offline) or live neural embeddings in Organisation → Governance. */
const embedPref = (ctx: Awaited<ReturnType<typeof getCtx>>) => ((ctx.org.settings as any).embeddingModel === 'live' ? undefined : 'cast-local-hash-512');
const gctx = (ctx: Awaited<ReturnType<typeof getCtx>>, ipId: string) => ({ orgId: ctx.org.id, userId: ctx.user.id, ipId, department: ctx.department, allowedProviders: ctx.org.settings.allowedProviders });

export async function createIp(org: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'ip.edit');
    const d = z.object({ name: z.string().min(2, 'Name is required').max(80), tagline: z.string().max(160), logline: z.string().max(600) }).parse({ name: str(fd, 'name'), tagline: str(fd, 'tagline'), logline: str(fd, 'logline') });
    const slug = await tx(ctx, async (q) => {
      let slug = slugify(d.name);
      if (await q.one(`select 1 from ips where slug = $1`, [slug])) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
      const studio = await q.one(`select id from studios order by created_at limit 1`);
      const ip = await q.one(`insert into ips(org_id, studio_id, slug, name, tagline, logline) values ($1,$2,$3,$4,$5,$6) returning id`, [ctx.org.id, studio?.id ?? null, slug, d.name, d.tagline || null, d.logline || null]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'ip.create', targetType: 'ip', targetId: ip.id, summary: `Created IP “${d.name}”` });
      return slug;
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true, redirect: `/o/${org}/ips/${slug}?tab=bible` };
  });
}

export async function updateBible(org: string, ipId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'ip.edit');
    const bible: Record<string, string> = {};
    for (const k of Object.keys(BIBLE_SECTIONS)) if (fd.has(k)) bible[k] = str(fd, k).slice(0, 20000);
    await tx(ctx, async (q) => {
      await q.query(`update ips set bible = bible || $2::jsonb, tagline = coalesce(nullif($3,''), tagline), logline = coalesce(nullif($4,''), logline), updated_at = now() where id = $1`, [ipId, json(bible), str(fd, 'tagline'), str(fd, 'logline')]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'ip.bible.update', targetType: 'ip', targetId: ipId, summary: `Updated brand bible (${Object.keys(bible).length} sections)` });
      await enqueue(q, ctx.org.id, 'knowledge.reindex', { ipId, userId: ctx.user.id });
    });
    revalidatePath(`/o/${org}/ips`, 'layout');
    return { ok: true, message: 'Brand bible saved. The knowledge index is refreshing in the background.' };
  });
}

export async function addRule(org: string, ipId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'ip.edit');
    const d = z.object({
      rule: z.string().min(4, 'Describe the rule').max(400), kind: z.enum(['fidelity', 'style', 'restriction', 'tone', 'narrative', 'commercial']), severity: z.enum(['hard', 'soft']),
      prompt_hint: z.string().max(300), negative_hint: z.string().max(300), character_id: z.string(),
    }).parse({ rule: str(fd, 'rule'), kind: str(fd, 'kind'), severity: str(fd, 'severity'), prompt_hint: str(fd, 'prompt_hint'), negative_hint: str(fd, 'negative_hint'), character_id: str(fd, 'character_id') });
    const appliesTo = fd.getAll('applies_to').map(String).filter(Boolean);
    await tx(ctx, async (q) => {
      const r = await q.one(
        `insert into creative_rules(org_id, ip_id, character_id, kind, rule, prompt_hint, negative_hint, severity, applies_to) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
        [ctx.org.id, ipId, d.character_id || null, d.kind, d.rule, d.prompt_hint || null, d.negative_hint || null, d.severity, appliesTo],
      );
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'rule.create', targetType: 'rule', targetId: r.id, summary: `Added creative rule: “${d.rule}”` });
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true, message: 'Rule added. It now applies to every relevant generation.' };
  });
}

export async function toggleRule(org: string, ruleId: string) {
  const ctx = await getCtx(org);
  assertCan(ctx, 'ip.edit');
  await tx(ctx, async (q) => {
    const r = await q.one(`update creative_rules set active = not active where id = $1 returning rule, active`, [ruleId]);
    if (r) await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: r.active ? 'rule.enable' : 'rule.disable', targetType: 'rule', targetId: ruleId, summary: `${r.active ? 'Enabled' : 'Disabled'} rule “${r.rule}”` });
  });
  revalidatePath(`/o/${org}`, 'layout');
}

export async function addWorld(org: string, ipId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'ip.edit');
    const name = str(fd, 'name');
    const description = str(fd, 'description');
    if (name.length < 2) return { ok: false, error: 'Give the world a name.' };
    const id = await tx(ctx, async (q) => {
      const w = await q.one(`insert into worlds(org_id, ip_id, name, description) values ($1,$2,$3,$4) returning id`, [ctx.org.id, ipId, name, description]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'world.create', targetType: 'world', targetId: w.id, summary: `Added world “${name}”` });
      return w.id;
    });
    await indexDoc(gctx(ctx, ipId), { ipId, source: 'bible', sourceId: id, title: `${name} — world`, body: description || name }, embedPref(ctx));
    revalidatePath(`/o/${org}/ips`, 'layout');
    return { ok: true, message: 'World added and indexed.' };
  });
}

/** Ingest reference material: pasted text or uploaded files. Text is indexed; binary files are stored as assets. */
export async function addKnowledge(org: string, ipId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'ip.edit');
    const g = gctx(ctx, ipId);
    const pref = embedPref(ctx);
    let indexed = 0;
    let stored = 0;
    const title = str(fd, 'title');
    const body = str(fd, 'body');
    if (body) {
      await indexDoc(g, { ipId, source: 'upload', title: title || body.slice(0, 60), body }, pref);
      indexed++;
    }
    for (const f of fd.getAll('files')) {
      if (!(f instanceof File) || !f.size) continue;
      if (f.size > 50 * 1024 * 1024) return { ok: false, error: `${f.name} is larger than 50 MB.` };
      const data = Buffer.from(await f.arrayBuffer());
      const isText = /^text\/|json|markdown/.test(f.type) || /\.(md|txt|csv|json)$/i.test(f.name);
      const asset = await createAsset({
        orgId: ctx.org.id, userId: ctx.user.id, ipId, kind: isText ? 'document' : kindFromMime(f.type, f.name), title: f.name, data, filename: f.name, mime: f.type || 'application/octet-stream',
        textContent: isText ? data.toString('utf8').slice(0, 500000) : null, tags: ['reference', 'ip-knowledge'], status: 'approved', provenance: { source: 'upload', uploadedBy: ctx.user.name },
      });
      stored++;
      if (isText) {
        await indexDoc(g, { ipId, source: 'asset', sourceId: asset.id, title: f.name, body: data.toString('utf8').slice(0, 200000) }, pref);
        indexed++;
      }
    }
    if (!indexed && !stored) return { ok: false, error: 'Paste some text or choose at least one file.' };
    revalidatePath(`/o/${org}/ips`, 'layout');
    return { ok: true, message: `${indexed} document(s) indexed${stored ? `, ${stored} file(s) stored privately` : ''}. PDF/Office text extraction is on the roadmap; their files are stored but not yet indexed.` };
  });
}

export async function reindex(org: string, ipId: string): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'ip.edit');
    await tx(ctx, (q) => enqueue(q, ctx.org.id, 'knowledge.reindex', { ipId, userId: ctx.user.id }));
    return { ok: true, message: 'Re-index queued.' };
  });
}

export async function testRetrieval(org: string, ipId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'knowledge.view');
    const q = str(fd, 'q');
    if (!q) return { ok: false, error: 'Type a question to test retrieval.' };
    const hits = await retrieve(gctx(ctx, ipId), q, { ipId, k: 5 });
    return { ok: true, data: hits.map((h) => ({ title: h.title, score: h.score, content: h.content.slice(0, 360), model: h.model })) };
  });
}

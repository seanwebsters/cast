import { beforeAll, describe, expect, it } from 'vitest';
import { driver, systemTx, tenantTx } from '@/lib/db';
import { canDecide, roleCan } from '@/lib/auth/rbac';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { chunk, retrieve } from '@/lib/knowledge';
import { localEmbed } from '@/lib/ai/local-embed';
import { buildContext, mentioned, visualPrompt } from '@/lib/ai/context';
import { generate, resolveModel } from '@/lib/ai/gateway';
import { NoProviderError } from '@/lib/ai/types';
import { estimateRun, validateGraph } from '@/lib/workflows/engine';
import { classify, plan } from '@/lib/services/intelligence';
import { ANIMATED_SHORT_GRAPH } from '@/lib/seed';

let org: string;
let ip: string;
beforeAll(async () => {
  await driver();
  org = (await systemTx((q) => q.one(`select id from organisations where slug = 'calm-studios'`))).id;
  ip = (await tenantTx(org, null, (q) => q.one(`select id from ips where slug = 'calmlings'`))).id;
});
const g = () => ({ orgId: org, userId: null });

describe('auth', () => {
  it('hashes and verifies passwords', async () => {
    const h = await hashPassword('correct horse battery');
    expect(await verifyPassword('correct horse battery', h)).toBe(true);
    expect(await verifyPassword('wrong', h)).toBe(false);
    expect(await verifyPassword('x', null)).toBe(false);
  });
  it('enforces the role matrix', () => {
    expect(roleCan('org_admin', 'admin.manage')).toBe(true);
    expect(roleCan('creative_director', 'admin.manage')).toBe(false);
    expect(roleCan('artist', 'generate')).toBe(true);
    expect(roleCan('artist', 'asset.approve')).toBe(false);
    expect(roleCan('collaborator', 'knowledge.view')).toBe(false);
    expect(canDecide('artist', 'producer')).toBe(false);
    expect(canDecide('producer', 'creative_director')).toBe(false);
    expect(canDecide('creative_director', 'creative_director')).toBe(true);
  });
});

describe('knowledge & context inheritance', () => {
  it('chunks long text', () => {
    const parts = chunk(Array.from({ length: 30 }, (_, i) => `Paragraph ${i} ${'word '.repeat(40)}`).join('\n\n'));
    expect(parts.length).toBeGreaterThan(3);
    expect(parts.every((p) => p.length < 1600)).toBe(true);
  });
  it('local embeddings are normalised and discriminative', () => {
    const a = localEmbed('moonlight across the water at dusk');
    const b = localEmbed('the road of moonlight on the water');
    const c = localEmbed('quarterly licensing revenue forecast');
    const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i], 0);
    expect(Math.abs(dot(a, a) - 1)).toBeLessThan(1e-6);
    expect(dot(a, b)).toBeGreaterThan(dot(a, c));
  });
  it('retrieves the relevant character profile', async () => {
    const hits = await retrieve(g(), 'who walks the road of moonlight across the sea at dusk?', { ipId: ip, k: 3 });
    expect(hits[0].title).toMatch(/Mångata/);
  });
  it('detects characters by name, with or without diacritics', () => {
    const chars = [{ name: 'Mångata', slug: 'mangata' }, { name: 'Wabi Sabi', slug: 'wabi-sabi' }, { name: 'Blue', slug: 'blue' }];
    expect(mentioned('A plush of Mangata and wabi sabi', chars).map((c) => c.slug)).toEqual(['mangata', 'wabi-sabi']);
  });
  it('every visual prompt inherits hard rules and canonical descriptions', async () => {
    const kintsugi = await tenantTx(org, null, (q) => q.one(`select id from characters where slug = 'kintsugi'`));
    const ctx = await buildContext(g(), { ipId: ip, module: 'film', characterIds: [kintsugi.id] });
    const p = visualPrompt(ctx, 'Kintsugi mending a cup');
    expect(p).toMatch(/tails of any kind/);
    expect(p).toMatch(/painterly 3D/);
    expect(p).toMatch(/gold crack lines/);
    // character-specific rules only for characters in scope
    expect(p).not.toMatch(/Mångata appears only at dusk/);
  });
  it('module-scoped rules apply only to their modules', async () => {
    const audio = await buildContext(g(), { ipId: ip, module: 'audio' });
    const consumer = await buildContext(g(), { ipId: ip, module: 'consumer' });
    expect(audio.rules.some((r) => /Sleep Stories/.test(r.rule))).toBe(true);
    expect(consumer.rules.some((r) => /Sleep Stories/.test(r.rule))).toBe(false);
  });
});

describe('AI gateway', () => {
  it('reports no live provider without credentials, and never fakes one', async () => {
    expect(resolveModel('image', {})).toBeNull();
    await expect(generate(g(), { capability: 'image', prompt: 'x' }, { purpose: 'test' })).rejects.toBeInstanceOf(NoProviderError);
    const blocked = await tenantTx(org, null, (q) => q.one(`select status, live from generations where purpose = 'test' order by created_at desc limit 1`));
    expect(blocked).toMatchObject({ status: 'blocked', live: false });
  });
  it('labels demonstration outputs when explicitly allowed', async () => {
    const r = await generate(g(), { capability: 'image', prompt: 'island' }, { purpose: 'test.demo', allowDemo: true });
    expect(r.live).toBe(false);
    expect(r.provider).toBe('demo');
    expect(r.publicUrl).toMatch(/^\/demo\//);
  });
  it('respects provider restrictions', () => {
    process.env.OPENAI_API_KEY = 'sk-test';
    expect(resolveModel('image', {})?.adapter.id).toBe('openai');
    expect(resolveModel('image', { allowedProviders: ['anthropic'] })).toBeNull();
    process.env.OPENAI_API_KEY = '';
  });
});

describe('workflow engine', () => {
  it('validates graphs and rejects cycles', () => {
    expect(validateGraph(ANIMATED_SHORT_GRAPH)).toEqual([]);
    const cyc = { nodes: [{ id: 'a', type: 'brief', label: 'a', x: 0, y: 0, config: {} }, { id: 'b', type: 'script', label: 'b', x: 0, y: 0, config: {} }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }] } as any;
    expect(validateGraph(cyc).join(' ')).toMatch(/cycle/);
  });
  it('estimates zero cost when nothing live is connected', () => {
    const est = estimateRun(ANIMATED_SHORT_GRAPH, {});
    expect(est.total).toBe(0);
    expect(est.lines.every((l) => !l.live)).toBe(true);
  });
});

describe('intelligence', () => {
  it('classifies requests', () => {
    expect(classify('Turn this character into a premium plush collection')).toBe('consumer');
    expect(classify('Identify inconsistencies across our latest creative assets')).toBe('inconsistency');
    expect(classify('Develop a mobile game concept')).toBe('game');
  });
  it('produces a labelled demonstration plan grounded in retrieved context', async () => {
    const r = await plan(g(), 'Create a 30-second animated short with Blue and Misogi', ip);
    expect(r.live).toBe(false);
    expect(r.plan.answer).toMatch(/Demonstration planner/);
    expect(r.ctx.characters.map((c) => c.name).sort()).toEqual(['Blue', 'Misogi']);
    expect(r.plan.workflowId).toBeTruthy();
  });
});

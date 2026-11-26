/**
 * Context-aware generation. Every tool in CAST (Character Studio, Production
 * modules, Workflow nodes, Intelligence) calls these functions, which always
 * inherit the IP's approved context and record full provenance.
 */
import { tenantTx } from '@/lib/db';
import { generate, type GatewayCtx } from '@/lib/ai/gateway';
import { buildContext, systemPrompt, visualPrompt, type IpContext, type Module } from '@/lib/ai/context';
import { createAsset } from './assets';

export interface GenOpts {
  ipId: string | null;
  projectId?: string | null;
  characterIds?: string[];
  module: Module;
  brief: string;
  model?: string | null;
  title?: string;
  tags?: string[];
  allowDemo?: boolean;
  runId?: string;
  stepId?: string;
  size?: '1024x1024' | '1536x1024' | '1024x1536';
  ctx?: IpContext;
}

const provenance = (o: GenOpts, ctx: IpContext, r: { provider: string; model: string; live: boolean; generationId: string | null }, prompt: string) => ({
  source: o.runId ? 'workflow' : 'generated',
  provider: r.provider,
  model: r.model,
  live: r.live,
  brief: o.brief,
  prompt,
  module: o.module,
  generationId: r.generationId,
  runId: o.runId ?? null,
  stepId: o.stepId ?? null,
  inheritedRules: ctx.rules.map((x) => ({ id: x.id, rule: x.rule, severity: x.severity })),
  references: ctx.refs.filter((x) => x.type !== 'rule'),
});

export async function generateImage(g: GatewayCtx, o: GenOpts) {
  const ctx = o.ctx ?? (await buildContext(g, { ipId: o.ipId, module: o.module, characterIds: o.characterIds, query: o.brief, k: 3 }));
  const prompt = visualPrompt(ctx, o.brief);
  const r = await generate({ ...g, ipId: o.ipId }, { capability: 'image', prompt, size: o.size ?? '1536x1024' }, {
    model: o.model, purpose: `${o.module}.image`, allowDemo: o.allowDemo, contextRefs: ctx.refs,
  });
  const asset = await createAsset({
    orgId: g.orgId, userId: g.userId, ipId: o.ipId, projectId: o.projectId, kind: 'image',
    title: o.title ?? o.brief.slice(0, 80), description: o.brief,
    data: r.data, mime: r.mime, filename: 'generation.png', publicUrl: r.publicUrl ?? null,
    status: 'in_review', tags: [...(o.tags ?? []), r.live ? 'ai-generated' : 'demonstration'],
    provenance: provenance(o, ctx, r, prompt), isDemo: !r.live,
    characterIds: ctx.characters.map((c) => c.id),
  });
  if (r.generationId) await tenantTx(g.orgId, g.userId, (q) => q.query(`update generations set output_asset_id = $2 where id = $1`, [r.generationId, asset.id]));
  return { assetId: asset.id, src: r.publicUrl ?? `/api/files/${asset.id}`, live: r.live, provider: r.provider, model: r.model, costCents: r.costCents, prompt, ctx };
}

export async function generateText(g: GatewayCtx, o: GenOpts & { role: string; instructions: string; json?: boolean; demo?: () => string; save?: boolean; maxTokens?: number }) {
  const ctx = o.ctx ?? (await buildContext(g, { ipId: o.ipId, module: o.module, characterIds: o.characterIds, query: o.brief }));
  const sys = systemPrompt(ctx, o.role);
  const prompt = `${o.instructions}\n\nBrief:\n${o.brief}`;
  let r = await generate({ ...g, ipId: o.ipId }, { capability: 'text', system: sys, prompt, json: o.json, maxTokens: o.maxTokens }, {
    model: o.model, purpose: `${o.module}.text`, allowDemo: o.allowDemo, contextRefs: ctx.refs,
  });
  if (!r.live && o.demo) r = { ...r, text: o.demo() };
  let assetId: string | null = null;
  if (o.save !== false && r.text) {
    const a = await createAsset({
      orgId: g.orgId, userId: g.userId, ipId: o.ipId, projectId: o.projectId, kind: 'text',
      title: o.title ?? o.brief.slice(0, 80), textContent: r.text, mime: 'text/markdown', status: 'draft',
      tags: [...(o.tags ?? []), r.live ? 'ai-generated' : 'demonstration'], provenance: provenance(o, ctx, r, prompt), isDemo: !r.live,
      characterIds: ctx.characters.map((c) => c.id),
    });
    assetId = a.id;
  }
  return { text: r.text ?? '', assetId, live: r.live, provider: r.provider, model: r.model, costCents: r.costCents, ctx };
}

export async function generateVoice(g: GatewayCtx, o: GenOpts & { text: string; voice?: string; instructions?: string }) {
  const ctx = o.ctx ?? (await buildContext(g, { ipId: o.ipId, module: o.module, characterIds: o.characterIds, detectCharacters: false }));
  const voiceCfg = ctx.characters[0]?.voice ?? {};
  const instructions = o.instructions ?? voiceCfg.direction ?? 'Warm, unhurried, gentle storytelling voice.';
  const r = await generate({ ...g, ipId: o.ipId }, { capability: 'audio.tts', text: o.text.slice(0, 4000), voice: o.voice ?? voiceCfg.ttsVoice, instructions }, {
    model: o.model, purpose: `${o.module}.voice`, contextRefs: ctx.refs,
  });
  const a = await createAsset({
    orgId: g.orgId, userId: g.userId, ipId: o.ipId, projectId: o.projectId, kind: 'audio', title: o.title ?? `Voiceover: ${o.text.slice(0, 50)}`,
    data: r.data, mime: r.mime, filename: 'voice.mp3', status: 'in_review', tags: [...(o.tags ?? []), 'voiceover', 'ai-generated'],
    provenance: { ...provenance(o, ctx, r, o.text), voiceDirection: instructions }, characterIds: ctx.characters.map((c) => c.id),
  });
  return { assetId: a.id, live: r.live, provider: r.provider, model: r.model, costCents: r.costCents };
}

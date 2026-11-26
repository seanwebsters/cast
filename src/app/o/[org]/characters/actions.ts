'use server';
import { revalidatePath } from 'next/cache';
import { json } from '@/lib/db';
import { assertCan, getCtx, tx, type Ctx } from '@/lib/server/ctx';
import { act, str } from '@/lib/server/action';
import { audit } from '@/lib/audit';
import { generateImage, generateText, generateVoice } from '@/lib/services/generate';
import { reviewConsistency } from '@/lib/services/consistency';
import { createAsset } from '@/lib/services/assets';
import { indexDoc } from '@/lib/knowledge';
import { characterDoc } from '@/lib/services/knowledge';
import type { ActionResult } from '@/components/ui-client';
import { TOOLS, type Tool } from './tools';

const g = (ctx: Ctx, ipId: string | null) => ({ orgId: ctx.org.id, userId: ctx.user.id, ipId, department: ctx.department, allowedProviders: ctx.org.settings.allowedProviders });
const demoOk = (ctx: Ctx) => ctx.org.settings.features?.demoOutputs !== false;



async function loadCharacter(ctx: Ctx, id: string) {
  const c = await tx(ctx, (q) => q.one(`select * from characters where id = $1`, [id]));
  if (!c) throw new Error('Character not found');
  return c;
}

export async function generateForCharacter(org: string, characterId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'generate');
    const c = await loadCharacter(ctx, characterId);
    const tool = (str(fd, 'tool') || 'concept') as Tool;
    if (!TOOLS[tool]) return { ok: false, error: 'Unknown tool' };
    const brief = str(fd, 'brief');
    const model = str(fd, 'model') || null;
    const expressions = (c.profile?.expressions ?? []).join(', ');
    const briefs: Record<Tool, string> = {
      concept: `Character concept art of ${c.name}. ${brief}`,
      expressions: `Character expression sheet of ${c.name}: a clean grid of six expressions (${expressions || 'happy, curious, sleepy, surprised, calm, laughing'}) on a soft neutral backdrop. ${brief}`,
      turnaround: `Character turnaround sheet of ${c.name}: front, three-quarter, side and back views side by side at identical scale on a soft neutral backdrop, orthographic, model-sheet layout. ${brief}`,
      pose: `${c.name} in this pose: ${brief || (c.profile?.poses ?? [])[0] || 'sitting calmly'}. Full body, soft neutral backdrop.`,
      environment: `${c.name} in an environment: ${brief || 'their home in the world, golden hour'}. Cinematic wide composition.`,
      animation: brief || `A 5-second idle animation of ${c.name}`,
    };
    if (TOOLS[tool].kind === 'text') {
      const r = await generateText(g(ctx, c.ip_id), {
        ipId: c.ip_id, characterIds: [c.id], module: 'character', brief: briefs.animation, model, allowDemo: demoOk(ctx), title: `${c.name}: animation prompt`, tags: ['animation-prompt'],
        role: 'You are a senior character animator and image-to-video prompt engineer.',
        instructions: `Write (1) an image-to-video prompt (one paragraph) that keeps ${c.name} exactly on-model, (2) camera and timing notes, (3) secondary-motion notes drawn from the character's animation reference, (4) a short list of things the video model must avoid.`,
        demo: () => `DEMONSTRATION OUTPUT (no language model connected)\n\nImage-to-video prompt: ${c.name} breathes slowly in place, ${c.visual}. Soft breeze moves the fur. Locked-off medium shot, 5 seconds, gentle ease-in/ease-out.\n\nSecondary motion: ${c.profile?.animation ?? 'subtle fur sway'}.\n\nAvoid: tails, fast motion, off-model colours, text.`,
      });
      revalidatePath(`/o/${org}/characters/${characterId}`);
      return { ok: true, message: r.live ? 'Animation prompt written and saved to the asset library.' : 'Demonstration output saved (no language model connected).', data: { text: r.text, assetId: r.assetId, live: r.live } };
    }
    const r = await generateImage(g(ctx, c.ip_id), {
      ipId: c.ip_id, characterIds: [c.id], module: 'character', brief: briefs[tool], model, allowDemo: demoOk(ctx),
      title: `${c.name}: ${TOOLS[tool].label}${brief ? ` — ${brief.slice(0, 40)}` : ''}`, tags: [tool, 'character-studio'], size: TOOLS[tool].size as any,
    });
    revalidatePath(`/o/${org}/characters/${characterId}`);
    return { ok: true, message: r.live ? `Generated with ${r.provider}:${r.model}. Sent to review.` : 'No live image provider is connected: a labelled demonstration placeholder was used.', data: { assetId: r.assetId, src: r.src, live: r.live, prompt: r.prompt } };
  });
}

export async function uploadReference(org: string, characterId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'character.edit');
    const c = await loadCharacter(ctx, characterId);
    const role = str(fd, 'role') || 'reference_front';
    if (!/^(reference_(front|side|rear)|expression|pose|appears|model3d)$/.test(role)) return { ok: false, error: 'Unknown reference slot' };
    const f = fd.get('file');
    if (!(f instanceof File) || !f.size) return { ok: false, error: 'Choose a file.' };
    const data = Buffer.from(await f.arrayBuffer());
    const a = await createAsset({
      orgId: ctx.org.id, userId: ctx.user.id, ipId: c.ip_id, kind: role === 'model3d' ? 'model3d' : f.type.startsWith('image/') ? 'image' : 'file', title: `${c.name} — ${role.replace('_', ' ')}`,
      data, filename: f.name, mime: f.type || 'application/octet-stream', status: 'approved', tags: ['reference', role], provenance: { source: 'upload', uploadedBy: ctx.user.name },
      rights: { owner: ctx.org.name, licence: 'Owned', commercialUse: true },
    });
    await tx(ctx, async (q) => {
      await q.query(`insert into asset_characters(org_id, asset_id, character_id, role) values ($1,$2,$3,$4) on conflict do nothing`, [ctx.org.id, a.id, c.id, role]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'character.reference', targetType: 'character', targetId: c.id, summary: `Added ${role.replace('_', ' ')} for ${c.name}` });
    });
    revalidatePath(`/o/${org}/characters/${characterId}`);
    return { ok: true, message: a.duplicateOf ? `Uploaded. Note: identical to existing asset “${a.duplicateOf.title}”.` : 'Reference uploaded and approved.' };
  });
}

export async function runConsistency(org: string, characterId: string, assetId: string): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'generate');
    const c = await loadCharacter(ctx, characterId);
    const r = await reviewConsistency(g(ctx, c.ip_id), assetId, characterId);
    revalidatePath(`/o/${org}/characters/${characterId}`);
    revalidatePath(`/o/${org}/assets/${assetId}`);
    return { ok: true, message: r.verdict === 'unavailable' ? 'No vision model connected; review recorded as unavailable.' : `Review complete: ${r.verdict} (${r.score}).` };
  });
}

export async function voiceSample(org: string, characterId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'generate');
    const c = await loadCharacter(ctx, characterId);
    const text = str(fd, 'text') || `Hello. I'm ${c.name}. ${c.tagline ?? ''}`;
    const r = await generateVoice(g(ctx, c.ip_id), { ipId: c.ip_id, characterIds: [c.id], module: 'character', brief: 'Voice sample', text, title: `${c.name}: voice sample` });
    revalidatePath(`/o/${org}/characters/${characterId}`);
    return { ok: true, message: `Voice sample generated with ${r.provider}:${r.model}.`, data: { assetId: r.assetId } };
  });
}

export async function updateCharacter(org: string, characterId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'character.edit');
    const fields = ['tagline', 'meaning', 'biography', 'personality', 'psychology', 'visual'] as const;
    const vals = fields.map((f) => str(fd, f).slice(0, 8000));
    const voice = { description: str(fd, 'voice_description'), direction: str(fd, 'voice_direction'), ttsVoice: str(fd, 'voice_tts') || 'sage' };
    const c = await tx(ctx, async (q) => {
      const row = await q.one(
        `update characters set tagline = $2, meaning = $3, biography = $4, personality = $5, psychology = $6, visual = $7, voice = voice || $8::jsonb,
                profile = jsonb_set(profile, '{history}', coalesce(profile->'history','[]'::jsonb) || $9::jsonb), updated_at = now()
          where id = $1 returning *`,
        [characterId, ...vals, json(voice), json([{ date: new Date().toISOString().slice(0, 10), note: `Profile updated by ${ctx.user.name}` }])],
      );
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'character.update', targetType: 'character', targetId: characterId, summary: `Updated ${row.name}’s profile` });
      return row;
    });
    await indexDoc(g(ctx, c.ip_id), { ipId: c.ip_id, source: 'character', sourceId: c.id, title: `${c.name} — character profile`, body: characterDoc(c) }, (ctx.org.settings as any).embeddingModel === 'live' ? undefined : 'cast-local-hash-512');
    revalidatePath(`/o/${org}/characters/${characterId}`);
    return { ok: true, message: 'Profile saved and re-indexed. Generations now use the updated description.' };
  });
}

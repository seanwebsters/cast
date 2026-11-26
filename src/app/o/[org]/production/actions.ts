'use server';
import { revalidatePath } from 'next/cache';
import { isUuid } from '@/lib/db';
import { assertCan, getCtx } from '@/lib/server/ctx';
import { act, str, strs } from '@/lib/server/action';
import { generateImage, generateText, generateVoice } from '@/lib/services/generate';
import { MODULE_ROLE, studioModule } from '@/lib/studio';
import type { ActionResult } from '@/components/ui-client';

export async function studioGenerate(org: string, moduleId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'generate');
    const mod = studioModule(moduleId);
    const tool = mod?.tools.find((t) => t.id === str(fd, 'tool'));
    if (!mod || !tool) return { ok: false, error: 'Unknown tool.' };
    if (tool.kind === 'planned' || tool.kind === 'link') return { ok: false, error: `${tool.label} is not available here. ${tool.needs ?? ''}` };
    const brief = str(fd, 'brief');
    if (brief.length < 4) return { ok: false, error: 'Write a short brief.' };
    const ipId = isUuid(str(fd, 'ip_id')) ? str(fd, 'ip_id') : null;
    const projectId = isUuid(str(fd, 'project_id')) ? str(fd, 'project_id') : null;
    const characterIds = strs(fd, 'character_ids').filter(isUuid);
    const g = { orgId: ctx.org.id, userId: ctx.user.id, ipId, department: ctx.department, allowedProviders: ctx.org.settings.allowedProviders };
    const common = { ipId, projectId, characterIds, module: mod.id, model: str(fd, 'model') || null, allowDemo: ctx.org.settings.features?.demoOutputs !== false, tags: [mod.id, tool.id] };
    let data: any;
    if (tool.kind === 'text') {
      const r = await generateText(g, { ...common, brief, role: MODULE_ROLE[mod.id], instructions: tool.instructions ?? '', title: `${tool.label}: ${brief.slice(0, 60)}`, maxTokens: 6000,
        demo: () => `DEMONSTRATION OUTPUT (no language model connected)\n\n${tool.label} for: ${brief}\n\nConnect Anthropic or OpenAI in the AI Gateway to generate this document. The request above, plus the IP context shown alongside, is exactly what will be sent.` });
      data = { text: r.text, assetId: r.assetId, live: r.live, model: `${r.provider}:${r.model}` };
    } else if (tool.kind === 'image') {
      const r = await generateImage(g, { ...common, brief: tool.instructions ? `${tool.instructions} ${brief}` : brief, title: `${tool.label}: ${brief.slice(0, 60)}`, size: tool.size });
      data = { assetId: r.assetId, src: r.src, live: r.live, model: `${r.provider}:${r.model}`, image: true };
    } else {
      const r = await generateVoice(g, { ...common, brief, text: brief, title: `${tool.label}: ${brief.slice(0, 50)}` });
      data = { assetId: r.assetId, live: r.live, model: `${r.provider}:${r.model}`, audio: true };
    }
    revalidatePath(`/o/${org}/production/${moduleId}`);
    return { ok: true, data };
  });
}

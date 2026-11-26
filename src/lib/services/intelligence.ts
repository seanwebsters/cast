/**
 * CAST Intelligence: a planner, not a chatbot. For each request it
 *  1. retrieves the IP's approved context (rules, characters, knowledge),
 *  2. reads production state (projects, workflows, review queue),
 *  3. proposes an execution plan mapped onto CAST modules and workflows,
 * and hands back launchable actions. Nothing is executed here: launching a
 * workflow goes through the normal cost estimate and approval gates.
 */
import { tenantTx } from '@/lib/db';
import { buildContext, systemPrompt, type IpContext } from '@/lib/ai/context';
import { generate, hasLive, parseJson, type GatewayCtx } from '@/lib/ai/gateway';

export interface PlanStep {
  title: string;
  module: 'film' | 'game' | 'social' | 'audio' | 'consumer' | 'character' | 'ip' | 'review';
  detail: string;
  deliverables?: string[];
}
export interface Plan {
  summary: string;
  answer: string;
  steps: PlanStep[];
  workflowId: string | null;
  workflowBrief: string | null;
  characterIds: string[];
  approvals: string[];
  risks: string[];
  intent: string;
  newProject?: { name: string; module: string } | null;
}

const INTENTS: [string, RegExp][] = [
  ['inconsistency', /inconsisten|off-model|consisten|audit|check (our|the) assets/i],
  ['consumer', /plush|merch|toy|product|packag|licens|retail/i],
  ['game', /game|play|level|mechanic/i],
  ['social', /campaign|social|tiktok|instagram|reel|short-form|post/i],
  ['film', /short|animat|film|episode|trailer|video|storyboard/i],
  ['audio', /sleep stor|audio|podcast|narrat|bedtime|soundscape|music/i],
  ['character', /new character|create a character|character that fits/i],
  ['strategy', /franchise|strategy|expan|roadmap|portfolio/i],
];
export const classify = (s: string) => INTENTS.find(([, r]) => r.test(s))?.[0] ?? 'general';

async function productionState(g: GatewayCtx, ipId: string | null) {
  return tenantTx(g.orgId, g.userId, async (q) => ({
    projects: await q.query(`select id, name, module, status, progress from projects where ($1::uuid is null or ip_id = $1) order by progress desc limit 12`, [ipId]),
    workflows: await q.query(`select id, name, description from workflows order by is_template desc, created_at limit 10`),
    review: await q.one(`select count(*)::int as n from assets where status = 'in_review'`),
  }));
}

function demoPlan(request: string, ctx: IpContext, state: Awaited<ReturnType<typeof productionState>>, intent: string): Plan {
  const names = ctx.characters.map((c) => c.name);
  const who = names.length ? names.join(', ') : 'the core cast';
  const wf = (n: RegExp) => state.workflows.find((w) => n.test(w.name))?.id ?? null;
  const hard = ctx.rules.filter((r) => r.severity === 'hard').map((r) => r.rule);
  const base: Record<string, Omit<Plan, 'answer' | 'characterIds' | 'intent' | 'risks'>> = {
    film: { summary: `An animated short featuring ${who}.`, workflowId: wf(/animated short/i), workflowBrief: request, approvals: ['Creative approval of key frames', 'Spend approval if video generation exceeds threshold'],
      steps: [{ title: 'Script', module: 'film', detail: 'Three to five gentle scenes built around one mindful practice.' }, { title: 'Storyboard & key frames', module: 'film', detail: 'Shot list and on-model key frames with the IP style rules applied.' }, { title: 'Image-to-video & voice', module: 'film', detail: 'Animate approved frames; narration in the house voice.' }, { title: 'Social cut-downs', module: 'social', detail: '9:16 and 1:1 edits for launch.' }] },
    social: { summary: `A short-form campaign with ${who}.`, workflowId: wf(/social/i), workflowBrief: request, approvals: ['Brand approval before publishing'],
      steps: [{ title: 'Concepts & captions', module: 'social', detail: 'Five post concepts with platform-specific hooks and captions.' }, { title: 'Hero visual', module: 'social', detail: 'Portrait key art per post.' }, { title: 'Calendar', module: 'social', detail: 'Schedule across the campaign window.' }] },
    consumer: { summary: `A premium product line based on ${who}.`, workflowId: null, workflowBrief: null, approvals: ['Creative approval of designs', 'Irreversible: release of dielines to manufacturer'],
      steps: [{ title: 'Product concepts', module: 'consumer', detail: 'Plush and soft-goods concepts that stay exactly on-model.' }, { title: 'Spec documents', module: 'consumer', detail: 'Materials, safety and size specs.' }, { title: 'Licensing deck', module: 'consumer', detail: 'Retail presentation with product visualisations.' }] },
    game: { summary: `A cosy game concept with ${who}.`, workflowId: null, workflowBrief: null, approvals: ['Creative approval of the concept'],
      steps: [{ title: 'Game concept & GDD', module: 'game', detail: 'Core loop built on the IP’s mindful practices; no fail states.' }, { title: 'Environment & UI art', module: 'game', detail: 'Key art and UI direction inheriting the visual rules.' }, { title: 'Prototype & playtest', module: 'game', detail: 'Interactive web prototype and playtest plan.' }] },
    audio: { summary: `A Sleep Story or audio series with ${who}.`, workflowId: null, workflowBrief: null, approvals: ['Creative approval of the script'],
      steps: [{ title: 'Story outline', module: 'audio', detail: 'Slow wind-down structure per the narrative rules.' }, { title: 'Script & voice', module: 'audio', detail: 'Narration in the character’s voice profile.' }, { title: 'Soundscape', module: 'audio', detail: 'Ambient bed (sound provider required).' }] },
    character: { summary: 'A new character that fits the world.', workflowId: wf(/expression/i), workflowBrief: request, approvals: ['Creative director approval before the character becomes canon'],
      steps: [{ title: 'Character brief', module: 'character', detail: 'Name from an untranslatable word, practice, personality and role.' }, { title: 'Concept & turnaround', module: 'character', detail: 'Concepts under the fidelity rules; turnaround once approved.' }, { title: 'Add to IP', module: 'ip', detail: 'Write the profile into the IP Studio so every tool inherits it.' }] },
    inconsistency: { summary: `Review the ${state.review?.n ?? 0} assets currently in review against approved references.`, workflowId: null, workflowBrief: null, approvals: [],
      steps: [{ title: 'Automated consistency review', module: 'review', detail: 'Vision-model comparison of each asset against the character’s approved references and rules.' }, { title: 'Triage', module: 'review', detail: 'Reject or regenerate failing assets; approve passes.' }] },
    strategy: { summary: 'A franchise expansion plan across formats.', workflowId: null, workflowBrief: null, approvals: [],
      steps: state.projects.slice(0, 4).map((p) => ({ title: `Extend “${p.name}”`, module: p.module, detail: `Currently ${p.status} at ${p.progress}%.` })) },
  };
  const b = base[intent] ?? base.film;
  return {
    ...b, intent, characterIds: ctx.characters.map((c) => c.id),
    risks: hard.slice(0, 3).map((r) => `Must hold: ${r}`),
    answer: `**Demonstration planner.** No language model is connected, so CAST built this plan from templates using your retrieved context: ${ctx.retrieved.length} knowledge passages, ${ctx.rules.length} rules and ${names.length} characters. Connect Anthropic or OpenAI in the AI Gateway for a bespoke plan.`,
  };
}

export async function plan(g: GatewayCtx, request: string, ipId: string | null): Promise<{ plan: Plan; ctx: IpContext; live: boolean; model?: string }> {
  const ctx = await buildContext(g, { ipId, module: 'intelligence', query: request, k: 8 });
  const state = await productionState(g, ipId);
  const intent = classify(request);
  if (!hasLive('text', g)) return { plan: demoPlan(request, ctx, state, intent), ctx, live: false };

  const sys = systemPrompt(ctx, 'You are CAST Intelligence, the creative operating system for an entertainment company. You plan production work across film & animation, games, social, audio & story and consumer products. You only use approved context. You never claim to have executed anything.');
  const prompt = `Request: ${request}

Current production state:
${state.projects.map((p) => `- ${p.name} [${p.module}, ${p.status}, ${p.progress}%]`).join('\n')}
Assets awaiting review: ${state.review?.n ?? 0}
Available workflows (id: name — description):
${state.workflows.map((w) => `- ${w.id}: ${w.name} — ${w.description}`).join('\n')}
Characters in this IP: ${ctx.characters.length ? ctx.characters.map((c) => c.name).join(', ') : '(none detected in the request; choose appropriate ones from the reference material)'}

Return JSON:
{"summary": "one sentence", "answer": "markdown, 120-250 words: your creative recommendation, grounded in the approved context, naming which rules and references shape it",
 "steps": [{"title": "", "module": "film|game|social|audio|consumer|character|ip|review", "detail": "", "deliverables": [""]}],
 "workflowId": "id of the best matching workflow above, or null", "workflowBrief": "a production-ready brief for that workflow, or null",
 "characterNames": ["exact names of characters involved"], "approvals": ["human approvals this plan requires (publishing, spend, irreversible changes)"],
 "risks": ["creative or brand risks to watch, referencing rules"], "newProject": {"name": "", "module": "film|game|social|audio|consumer"} or null}`;
  const r = await generate({ ...g, ipId }, { capability: 'text', system: sys, prompt, json: true, maxTokens: 3000 }, { purpose: 'intelligence.plan', contextRefs: ctx.refs });
  const j = parseJson<any>(r.text) ?? {};
  const all = await tenantTx(g.orgId, g.userId, (q) => q.query(`select id, name from characters where ($1::uuid is null or ip_id = $1)`, [ipId]));
  const names: string[] = Array.isArray(j.characterNames) ? j.characterNames : [];
  const characterIds = [...new Set([...ctx.characters.map((c) => c.id), ...all.filter((c) => names.some((n) => n.toLowerCase() === c.name.toLowerCase())).map((c) => c.id)])];
  const wfOk = state.workflows.some((w) => w.id === j.workflowId);
  return {
    live: true, model: `${r.provider}:${r.model}`, ctx,
    plan: {
      intent, summary: String(j.summary ?? ''), answer: String(j.answer ?? r.text ?? ''), steps: Array.isArray(j.steps) ? j.steps.slice(0, 8) : [],
      workflowId: wfOk ? j.workflowId : null, workflowBrief: wfOk ? j.workflowBrief ?? request : null, characterIds,
      approvals: Array.isArray(j.approvals) ? j.approvals : [], risks: Array.isArray(j.risks) ? j.risks : [], newProject: j.newProject?.name ? j.newProject : null,
    },
  };
}

/**
 * CAST Workflow Engine.
 *
 * A workflow is a DAG of typed production stages. Launching it snapshots the
 * graph into a run and creates one step per node. The engine advances the run
 * by queueing every step whose upstream steps have finished; each step executes
 * as a background job through the AI gateway with IP context inherited from the
 * run's brief. Approval gates pause the run until an authorised human decides.
 * Any step can be regenerated, which resets it and everything downstream.
 */
import { json, tenantTx, type Q } from '@/lib/db';
import { audit } from '@/lib/audit';
import { estimateCents, resolveModel, type GatewayCtx } from '@/lib/ai/gateway';
import { buildContext } from '@/lib/ai/context';
import { generateImage, generateText, generateVoice } from '@/lib/services/generate';
import { enqueue } from '@/lib/jobs/queue';
import { NODE_DEFS, type WfGraph, type WfNode } from './types';

export interface RunInputs {
  brief: string;
  ipId: string | null;
  characterIds: string[];
  projectId?: string | null;
}

const parents = (g: WfGraph, id: string) => g.edges.filter((e) => e.to === id).map((e) => e.from);
const children = (g: WfGraph, id: string) => g.edges.filter((e) => e.from === id).map((e) => e.to);
function descendants(g: WfGraph, id: string, acc = new Set<string>()) {
  for (const c of children(g, id)) if (!acc.has(c)) { acc.add(c); descendants(g, c, acc); }
  return acc;
}

export function validateGraph(g: WfGraph): string[] {
  const errs: string[] = [];
  const ids = new Set(g.nodes.map((n) => n.id));
  if (!g.nodes.length) errs.push('The workflow has no stages.');
  for (const e of g.edges) if (!ids.has(e.from) || !ids.has(e.to)) errs.push('An edge points at a missing stage.');
  for (const n of g.nodes) if (!NODE_DEFS[n.type]) errs.push(`Unknown stage type “${n.type}”.`);
  // cycle check (Kahn)
  const indeg = new Map(g.nodes.map((n) => [n.id, 0]));
  for (const e of g.edges) indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
  const queue = [...indeg].filter(([, d]) => d === 0).map(([id]) => id);
  let seen = 0;
  while (queue.length) {
    const id = queue.shift()!;
    seen++;
    for (const c of children(g, id)) {
      indeg.set(c, indeg.get(c)! - 1);
      if (indeg.get(c) === 0) queue.push(c);
    }
  }
  if (seen !== g.nodes.length) errs.push('The workflow contains a cycle.');
  return errs;
}

/** Estimated cost of one run, in cents, using each stage's selected model. */
export function estimateRun(g: WfGraph, ctx: Pick<GatewayCtx, 'allowedProviders'>) {
  let total = 0;
  const lines: { node: string; label: string; cents: number; live: boolean }[] = [];
  for (const n of g.nodes) {
    const def = NODE_DEFS[n.type];
    if (!def.capability) continue;
    const r = resolveModel(def.capability, ctx, n.config.model);
    const ref = r ? `${r.adapter.id}:${r.model}` : null;
    const cents = r ? estimateCents(def.capability, ref, def.batch ? n.config.count ?? 3 : 1) : 0;
    lines.push({ node: n.id, label: n.label, cents, live: !!r });
    total += cents;
  }
  return { total, lines };
}

export async function launchRun(
  g: GatewayCtx & { approvalThresholdCents?: number },
  workflowId: string,
  inputs: RunInputs,
): Promise<{ runId: string; needsApproval: boolean; estimate: number }> {
  const wf = await tenantTx(g.orgId, g.userId, (q) => q.one(`select id, name, graph from workflows where id = $1`, [workflowId]));
  if (!wf) throw new Error('Workflow not found');
  const graph = wf.graph as WfGraph;
  const errs = validateGraph(graph);
  if (errs.length) throw new Error(errs.join(' '));
  const est = estimateRun(graph, g);
  const threshold = g.approvalThresholdCents ?? 500;
  const needsApproval = est.total > threshold;

  const runId = await tenantTx(g.orgId, g.userId, async (q) => {
    const run = await q.one<{ id: string }>(
      `insert into workflow_runs(org_id, workflow_id, project_id, ip_id, status, inputs, graph, created_by)
       values ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8) returning id`,
      [g.orgId, workflowId, inputs.projectId ?? null, inputs.ipId, needsApproval ? 'awaiting_approval' : 'queued', json(inputs), json(graph), g.userId],
    );
    for (const n of graph.nodes)
      await q.query(`insert into workflow_steps(org_id, run_id, node_id, status) values ($1,$2,$3,'pending')`, [g.orgId, run!.id, n.id]);
    await audit(q, { orgId: g.orgId, actorId: g.userId, action: 'workflow.launch', targetType: 'workflow_run', targetId: run!.id, summary: `Launched “${wf.name}” (est. $${(est.total / 100).toFixed(2)})` });
    if (needsApproval) {
      await q.query(
        `insert into approvals(org_id, kind, subject_type, subject_id, title, detail, requested_by, required_role, meta)
         values ($1,'spend','workflow_run',$2,$3,$4,$5,'producer',$6::jsonb)`,
        [g.orgId, run!.id, `Spend approval: ${wf.name}`, `Estimated AI cost $${(est.total / 100).toFixed(2)} exceeds the $${(threshold / 100).toFixed(2)} sign-off threshold.`, g.userId, json({ estimate: est })],
      );
    } else {
      await enqueue(q, g.orgId, 'workflow.advance', { runId: run!.id });
    }
    return run!.id;
  });
  return { runId, needsApproval, estimate: est.total };
}

/** Queue every step whose dependencies are satisfied; settle the run status. Runs in the job worker. */
export async function advance(orgId: string, runId: string) {
  await tenantTx(orgId, null, async (q) => {
    const run = await q.one(`select id, status, graph from workflow_runs where id = $1 for update`, [runId]);
    if (!run || ['completed', 'failed', 'cancelled'].includes(run.status)) return;
    const graph = run.graph as WfGraph;
    const steps = await q.query<{ node_id: string; status: string }>(`select node_id, status from workflow_steps where run_id = $1`, [runId]);
    const st = new Map(steps.map((s) => [s.node_id, s.status]));
    const done = (s?: string) => s === 'completed' || s === 'skipped';

    if ([...st.values()].some((s) => s === 'failed' || s === 'rejected')) {
      await q.query(`update workflow_runs set status = 'failed', finished_at = now() where id = $1`, [runId]);
      return;
    }
    let queued = 0;
    for (const n of graph.nodes) {
      if (st.get(n.id) !== 'pending') continue;
      if (parents(graph, n.id).every((p) => done(st.get(p)))) {
        await q.query(`update workflow_steps set status = 'queued' where run_id = $1 and node_id = $2`, [runId, n.id]);
        await enqueue(q, orgId, 'workflow.step', { runId, nodeId: n.id }, { maxAttempts: 2 });
        st.set(n.id, 'queued');
        queued++;
      }
    }
    const vals = [...st.values()];
    const status = vals.every(done) ? 'completed'
      : vals.some((s) => s === 'queued' || s === 'running') ? 'running'
      : vals.some((s) => s === 'awaiting_approval') ? 'awaiting_approval' : 'running';
    await q.query(
      `update workflow_runs set status = $2, started_at = coalesce(started_at, now()), finished_at = case when $2 = 'completed' then now() else null end,
              cost_cents = (select coalesce(sum(cost_cents),0) from workflow_steps where run_id = $1) where id = $1`,
      [runId, status],
    );
    if (status === 'completed') {
      const r = await q.one(`select created_by, project_id from workflow_runs where id = $1`, [runId]);
      await audit(q, { orgId, actorId: r?.created_by, action: 'workflow.complete', targetType: 'workflow_run', targetId: runId, summary: 'Workflow run completed' });
      if (r?.project_id) await q.query(`update projects set spent_cents = spent_cents + (select ceil(cost_cents) from workflow_runs where id = $1) where id = $2`, [runId, r.project_id]);
    }
    void queued;
  });
}

interface StepEnv {
  g: GatewayCtx;
  allowDemo: boolean;
  runId: string;
  stepId: string;
  node: WfNode;
  inputs: RunInputs;
  upstream: Record<string, any>; // node id → output (all ancestors)
  upstreamTypes: Record<string, string>;
}

const latest = (env: StepEnv, ...types: string[]) => {
  for (const t of types) {
    const id = Object.keys(env.upstream).reverse().find((k) => env.upstreamTypes[k] === t);
    if (id) return env.upstream[id];
  }
  return null;
};

function demoScript(env: StepEnv, names: string[]) {
  const cast = names.length ? names.join(', ') : 'the characters';
  return `DEMONSTRATION SCRIPT (no language model connected)\n\nTITLE: ${env.inputs.brief.slice(0, 60)}\n\nSCENE 1 — EXT. MEADOW HILL — GOLDEN HOUR\n${cast} gather on the hill as the light softens. A gentle breeze moves the grass.\n\nNARRATOR (V.O.)\nSome moments ask us only to notice them.\n\nSCENE 2 — EXT. SHORELINE — DUSK\nThe group follows a path of light across the water, unhurried.\n\nNARRATOR (V.O.)\nBreathe in… and let the evening arrive.\n\nSCENE 3 — EXT. TREEHOUSE — NIGHT\nWindows glow. One by one, the friends settle, eyes closing.\n\nNARRATOR (V.O.)\nGoodnight, little world.`;
}

async function executeNode(env: StepEnv): Promise<{ output: any; assetIds: string[]; cost: number; provider?: string; model?: string; live?: boolean; status?: 'completed' | 'skipped' | 'awaiting_approval' }> {
  const { node, inputs, g } = env;
  const base = { ipId: inputs.ipId, projectId: inputs.projectId, characterIds: inputs.characterIds, model: node.config.model, runId: env.runId, stepId: env.stepId, allowDemo: env.allowDemo };

  switch (node.type) {
    case 'brief':
      return { output: { text: inputs.brief }, assetIds: [], cost: 0 };

    case 'character_refs': {
      const refs = await tenantTx(g.orgId, g.userId, (q) =>
        q.query(`select a.id, a.title, string_agg(distinct c.name, ', ') as name from asset_characters ac join assets a on a.id = ac.asset_id join characters c on c.id = ac.character_id
                  where ac.character_id = any($1::uuid[]) and a.status = 'approved' and a.kind = 'image' group by a.id, a.title order by bool_or(ac.role like 'reference%') desc limit 12`, [inputs.characterIds]),
      );
      return { output: { references: refs }, assetIds: refs.map((r) => r.id), cost: 0 };
    }

    case 'script':
    case 'text': {
      const prior = latest(env, 'text', 'script')?.text;
      const ctx = await buildContext(g, { ipId: inputs.ipId, module: 'film', characterIds: inputs.characterIds, query: inputs.brief });
      const r = await generateText(g, {
        ...base, module: 'film', ctx, brief: prior ? `${inputs.brief}\n\nPrevious stage output:\n${prior}` : inputs.brief,
        role: node.type === 'script' ? 'You are an award-winning children’s animation screenwriter.' : 'You are a senior creative producer.',
        instructions: node.config.instructions || (node.type === 'script'
          ? 'Write a short screenplay (3–5 scenes, about 30–60 seconds of screen time) in standard screenplay format with scene headings, action and narrator/character lines. Keep every character exactly on-model and obey every creative rule.'
          : 'Complete the brief.'),
        title: `${node.label} — ${inputs.brief.slice(0, 50)}`, tags: ['workflow', node.type],
        demo: () => demoScript(env, ctx.characters.map((c) => c.name)),
      });
      return { output: { text: r.text }, assetIds: r.assetId ? [r.assetId] : [], cost: r.costCents, provider: r.provider, model: r.model, live: r.live };
    }

    case 'storyboard': {
      const script: string = latest(env, 'script', 'text')?.text ?? inputs.brief;
      const r = await generateText(g, {
        ...base, module: 'film', brief: script, json: true, save: false,
        role: 'You are a storyboard supervisor for premium animation.',
        instructions: `Break the script into ${node.config.count ?? 4} key shots. Return JSON {"shots":[{"n":1,"title":"","description":"visual description of the frame for an image model, naming the characters","camera":"","duration":"3s"}]}`,
        demo: () => JSON.stringify({ shots: script.split(/SCENE \d+ — /).slice(1, 5).map((s: string, i: number) => ({ n: i + 1, title: s.split('\n')[0], description: s.split('\n')[1] ?? s.slice(0, 160), camera: ['Wide establishing', 'Medium two-shot', 'Slow push-in', 'Close-up'][i % 4], duration: '4s' })) }),
      });
      let shots: any[] = [];
      try { shots = JSON.parse(r.text.slice(r.text.indexOf('{'), r.text.lastIndexOf('}') + 1)).shots ?? []; } catch { /* handled below */ }
      if (!shots.length) throw new Error('The storyboard stage returned no shots');
      const text = shots.map((s) => `${s.n}. ${s.title} — ${s.camera} (${s.duration})\n${s.description}`).join('\n\n');
      const { createAsset } = await import('@/lib/services/assets');
      const a = await createAsset({ orgId: g.orgId, userId: g.userId, ipId: inputs.ipId, projectId: inputs.projectId, kind: 'text', title: `Storyboard — ${inputs.brief.slice(0, 50)}`, textContent: text, mime: 'text/markdown', tags: ['workflow', 'storyboard', r.live ? 'ai-generated' : 'demonstration'], provenance: { source: 'workflow', runId: env.runId, provider: r.provider, model: r.model, live: r.live }, isDemo: !r.live, characterIds: inputs.characterIds });
      return { output: { shots, text }, assetIds: [a.id], cost: r.costCents, provider: r.provider, model: r.model, live: r.live };
    }

    case 'image': {
      const shots: any[] = latest(env, 'storyboard')?.shots ?? [{ n: 1, description: inputs.brief, title: 'Key art' }];
      const count = Math.min(node.config.count ?? 3, shots.length, 6);
      const ctx = await buildContext(g, { ipId: inputs.ipId, module: 'film', characterIds: inputs.characterIds, detectCharacters: false });
      const results = await Promise.all(
        shots.slice(0, count).map((s) => {
          const extra = node.config.instructions ? `\n${node.config.instructions}` : '';
          return generateImage(g, { ...base, module: 'film', ctx, brief: `Storyboard frame ${s.n}: ${s.description}${s.camera ? ` Camera: ${s.camera}.` : ''}${extra}`, title: `Frame ${s.n} — ${s.title ?? ''}`.trim(), size: node.config.size ?? '1536x1024', tags: ['workflow', 'keyframe'] });
        }),
      );
      return { output: { frames: results.map((r, i) => ({ shot: shots[i].n, assetId: r.assetId })) }, assetIds: results.map((r) => r.assetId), cost: results.reduce((s, r) => s + r.costCents, 0), provider: results[0]?.provider, model: results[0]?.model, live: results.every((r) => r.live) };
    }

    case 'voiceover': {
      const script: string = latest(env, 'script', 'text')?.text ?? inputs.brief;
      const narration = script.split('\n').filter((l: string, i: number, arr: string[]) => /V\.O\.|NARRATOR/i.test(arr[i - 1] ?? '') && l.trim()).join(' ') || script.slice(0, 600);
      if (!resolveModel('audio.tts', g, node.config.model))
        return { output: { skipped: true, reason: 'No voice provider is connected. Connect OpenAI (voice) or ElevenLabs (planned) to generate narration.', narration }, assetIds: [], cost: 0, status: 'skipped' };
      const r = await generateVoice(g, { ...base, module: 'film', brief: inputs.brief, text: narration, title: `Narration — ${inputs.brief.slice(0, 40)}`, tags: ['workflow'] });
      return { output: { narration, assetId: r.assetId }, assetIds: [r.assetId], cost: r.costCents, provider: r.provider, model: r.model, live: r.live };
    }

    case 'video':
    case 'sound': {
      const cap = NODE_DEFS[node.type].capability!;
      if (!resolveModel(cap, g, node.config.model))
        return {
          output: { skipped: true, reason: node.type === 'video' ? 'No video provider is connected. Runway, Kling, Seedance and Google Veo adapters are planned; this stage will run once one is connected.' : 'No sound-design provider is connected. ElevenLabs sound effects are planned.' },
          assetIds: [], cost: 0, status: 'skipped',
        };
      throw new Error(`${node.label}: provider execution not implemented`);
    }

    case 'approval': {
      const assetIds = Object.values(env.upstream).flatMap((o: any) => (o?.frames?.map((f: any) => f.assetId) ?? []).concat(o?.assetId ? [o.assetId] : []));
      await tenantTx(g.orgId, g.userId, async (q) => {
        const thumb = assetIds.length ? await q.one(`select coalesce(public_url, '/api/files/' || id) as u from assets where id = $1 and kind = 'image'`, [assetIds[0]]) : null;
        const run = await q.one(`select w.name from workflow_runs r join workflows w on w.id = r.workflow_id where r.id = $1`, [env.runId]);
        await q.query(
          `insert into approvals(org_id, kind, subject_type, subject_id, title, detail, thumb_url, requested_by, required_role, meta)
           values ($1,'workflow_gate','workflow_step',$2,$3,$4,$5,$6,$7,$8::jsonb)`,
          [g.orgId, env.stepId, `${node.label}: ${run?.name ?? 'workflow'}`, `Review ${assetIds.length} output(s) before the run continues.`, thumb?.u ?? null, g.userId, node.config.requiredRole ?? 'creative_director', json({ runId: env.runId, nodeId: node.id, assetIds })],
        );
      });
      return { output: { assetIds }, assetIds, cost: 0, status: 'awaiting_approval' };
    }

    case 'export': {
      const all = Object.values(env.upstream).flatMap((o: any) => [o?.assetId, ...(o?.frames?.map((f: any) => f.assetId) ?? []), ...(o?.assetIds ?? [])]).filter(Boolean);
      const steps = await tenantTx(g.orgId, g.userId, (q) => q.query<{ asset_ids: string[] }>(`select asset_ids from workflow_steps where run_id = $1`, [env.runId]));
      const ids = [...new Set([...all, ...steps.flatMap((s) => s.asset_ids)])];
      const id = await tenantTx(g.orgId, g.userId, async (q) => {
        const c = await q.one<{ id: string }>(`insert into collections(org_id, name, description) values ($1,$2,$3) returning id`, [g.orgId, `Export — ${inputs.brief.slice(0, 60)}`, `Final export of workflow run ${env.runId}`]);
        for (const a of ids) await q.query(`insert into collection_assets(org_id, collection_id, asset_id) values ($1,$2,$3) on conflict do nothing`, [g.orgId, c!.id, a]);
        return c!.id;
      });
      return { output: { collectionId: id, count: ids.length }, assetIds: [], cost: 0 };
    }
  }
}

/** Execute one step. Called by the job worker. */
export async function runStep(orgId: string, runId: string, nodeId: string) {
  const loaded = await tenantTx(orgId, null, async (q) => {
    const run = await q.one(`select r.*, o.settings from workflow_runs r join organisations o on o.id = r.org_id where r.id = $1`, [runId]);
    if (!run || ['failed', 'cancelled', 'completed'].includes(run.status)) return null;
    const step = await q.one(`update workflow_steps set status = 'running', started_at = now(), attempt = attempt + 1, error = null where run_id = $1 and node_id = $2 and status in ('queued','running') returning id`, [runId, nodeId]);
    if (!step) return null;
    const outs = await q.query(`select node_id, output from workflow_steps where run_id = $1 and status in ('completed','skipped')`, [runId]);
    const member = await q.one(`select department from memberships where user_id = $1`, [run.created_by]);
    return { run, step, outs, department: member?.department ?? null };
  });
  if (!loaded) return;
  const { run, step } = loaded;
  const graph = run.graph as WfGraph;
  const node = graph.nodes.find((n) => n.id === nodeId)!;
  // ancestors in topological order
  const anc: string[] = [];
  const visit = (id: string) => { for (const p of parents(graph, id)) if (!anc.includes(p)) { visit(p); anc.push(p); } };
  visit(nodeId);
  const outMap = new Map(loaded.outs.map((o) => [o.node_id, o.output]));
  const upstream: Record<string, any> = {};
  const upstreamTypes: Record<string, string> = {};
  for (const a of anc) if (outMap.has(a)) { upstream[a] = outMap.get(a); upstreamTypes[a] = graph.nodes.find((n) => n.id === a)!.type; }

  const g: GatewayCtx = { orgId, userId: run.created_by, ipId: run.ip_id, department: loaded.department, allowedProviders: run.settings?.allowedProviders };
  try {
    const r = await executeNode({ g, allowDemo: run.settings?.features?.demoOutputs !== false, runId, stepId: step.id, node, inputs: run.inputs, upstream, upstreamTypes });
    await tenantTx(orgId, null, (q) =>
      q.query(
        `update workflow_steps set status = $3, output = $4::jsonb, asset_ids = $5::uuid[], cost_cents = $6, provider = $7, model = $8, live = $9,
                finished_at = case when $3 = 'awaiting_approval' then null else now() end where run_id = $1 and node_id = $2`,
        [runId, nodeId, r.status ?? 'completed', json(r.output), r.assetIds, r.cost, r.provider ?? null, r.model ?? null, r.live ?? null],
      ),
    );
  } catch (e: any) {
    await tenantTx(orgId, null, (q) => q.query(`update workflow_steps set error = $3 where run_id = $1 and node_id = $2`, [runId, nodeId, String(e?.message ?? e).slice(0, 1000)]));
    throw e;
  }
  await advanceNow(orgId, runId);
}

/** Final failure hook (after retries are exhausted). */
export async function markStepFailed(orgId: string, runId: string, nodeId: string, error: string) {
  await tenantTx(orgId, null, (q) => q.query(`update workflow_steps set status = 'failed', error = $3, finished_at = now() where run_id = $1 and node_id = $2`, [runId, nodeId, error.slice(0, 1000)]));
  await advanceNow(orgId, runId);
}

async function advanceNow(orgId: string, runId: string) {
  await tenantTx(orgId, null, (q) => enqueue(q, orgId, 'workflow.advance', { runId }));
}

/** Reset a step and everything downstream, then re-run. */
export async function regenerateStep(q: Q, orgId: string, userId: string, runId: string, nodeId: string) {
  const run = await q.one(`select graph, status from workflow_runs where id = $1`, [runId]);
  if (!run) throw new Error('Run not found');
  const ids = [nodeId, ...descendants(run.graph, nodeId)];
  await q.query(`update workflow_steps set status = 'pending', output = null, asset_ids = '{}', error = null, finished_at = null, cost_cents = 0 where run_id = $1 and node_id = any($2::text[])`, [runId, ids]);
  await q.query(`update approvals set status = 'cancelled' where status = 'pending' and subject_type = 'workflow_step' and subject_id in (select id from workflow_steps where run_id = $1 and node_id = any($2::text[]))`, [runId, ids]);
  await q.query(`update workflow_runs set status = 'running', finished_at = null where id = $1`, [runId]);
  await audit(q, { orgId, actorId: userId, action: 'workflow.regenerate', targetType: 'workflow_run', targetId: runId, summary: `Regenerated stage ${nodeId} and ${ids.length - 1} downstream stage(s)` });
  await enqueue(q, orgId, 'workflow.advance', { runId });
}

export async function cancelRun(q: Q, orgId: string, userId: string, runId: string) {
  await q.query(`update workflow_runs set status = 'cancelled', finished_at = now() where id = $1 and status not in ('completed','failed')`, [runId]);
  await q.query(`update workflow_steps set status = 'skipped' where run_id = $1 and status in ('pending','queued','awaiting_approval')`, [runId]);
  await q.query(`update approvals set status = 'cancelled' where status = 'pending' and ((subject_type = 'workflow_run' and subject_id = $1) or (meta->>'runId') = $1::text)`, [runId]);
  await audit(q, { orgId, actorId: userId, action: 'workflow.cancel', targetType: 'workflow_run', targetId: runId, summary: 'Cancelled workflow run' });
}

/** Called when an approval tied to a workflow is decided. */
export async function onApprovalDecided(q: Q, orgId: string, approval: any, approved: boolean) {
  if (approval.subject_type === 'workflow_run') {
    if (approved) {
      await q.query(`update workflow_runs set status = 'queued' where id = $1`, [approval.subject_id]);
      await enqueue(q, orgId, 'workflow.advance', { runId: approval.subject_id });
    } else {
      await q.query(`update workflow_runs set status = 'cancelled', finished_at = now() where id = $1`, [approval.subject_id]);
    }
  }
  if (approval.subject_type === 'workflow_step') {
    await q.query(`update workflow_steps set status = $2, finished_at = now() where id = $1`, [approval.subject_id, approved ? 'completed' : 'rejected']);
    const ids: string[] = approval.meta?.assetIds ?? [];
    if (ids.length) await q.query(`update assets set status = $2 where id = any($1::uuid[]) and status = 'in_review'`, [ids, approved ? 'approved' : 'rejected']);
    await enqueue(q, orgId, 'workflow.advance', { runId: approval.meta.runId });
  }
}


import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCtx, tx, can, staffOnly } from '@/lib/server/ctx';
import { isUuid } from '@/lib/db';
import { Badge, DemoTag, fmtDate, LiveTag, money, PageHeader, Panel, Status, Thumb, timeAgo } from '@/components/ui';
import { AutoRefresh } from '@/components/ui-client';
import { GraphCanvas } from '@/components/workflow/GraphCanvas';
import { NODE_DEFS, type WfGraph } from '@/lib/workflows/types';
import { RunControls, StepRegenerate } from './controls';
import { cancel, regenerate } from '../../actions';

export const metadata = { title: 'Workflow run' };

export default async function RunPage({ params }: { params: Promise<{ org: string; runId: string }> }) {
  const { org, runId } = await params;
  if (!isUuid(runId)) notFound();
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const d = await tx(ctx, async (q) => {
    const run = await q.one(`select r.*, w.name, w.id as wid, u.name as by, p.name as project_name from workflow_runs r join workflows w on w.id = r.workflow_id left join users u on u.id = r.created_by left join projects p on p.id = r.project_id where r.id = $1`, [runId]);
    if (!run) return null;
    const steps = await q.query(`select * from workflow_steps where run_id = $1`, [runId]);
    const assetIds = steps.flatMap((s) => s.asset_ids);
    const assets = assetIds.length ? await q.query(`select id, title, kind, status, public_url, storage_key, is_demo, text_content from assets where id = any($1::uuid[])`, [assetIds]) : [];
    const approvals = await q.query(`select id, subject_id, status, required_role from approvals where (subject_type = 'workflow_run' and subject_id = $1) or (meta->>'runId') = $1::text order by created_at desc`, [runId]);
    const chars = await q.query(`select id, name from characters where id = any($1::uuid[])`, [run.inputs?.characterIds ?? []]);
    return { run, steps, assets: new Map(assets.map((a) => [a.id, a])), approvals, chars };
  });
  if (!d) notFound();
  const { run } = d;
  const graph = run.graph as WfGraph;
  const steps = new Map(d.steps.map((s) => [s.node_id, s]));
  const statuses = Object.fromEntries(d.steps.map((s) => [s.node_id, s.status]));
  const active = ['queued', 'running'].includes(run.status) || d.steps.some((s) => ['queued', 'running'].includes(s.status));
  // topological order for the step list
  const order: string[] = [];
  const visit = (id: string) => { if (order.includes(id)) return; graph.edges.filter((e) => e.to === id).forEach((e) => visit(e.from)); order.push(id); };
  graph.nodes.forEach((n) => visit(n.id));
  const runner = can(ctx, 'workflow.run');
  const spendGate = d.approvals.find((a) => a.subject_id === runId && a.status === 'pending');

  return (
    <>
      <AutoRefresh active={active} />
      <PageHeader
        eyebrow={<><Link href={`/o/${org}/workflows`} className="hover:underline">Workflow Engine</Link> / <Link href={`/o/${org}/workflows/${run.wid}`} className="hover:underline">{run.name}</Link></>}
        title={<span className="flex flex-wrap items-center gap-3">Run · {fmtDate(run.created_at, { dateStyle: 'medium', timeStyle: 'short' })}<Status s={run.status} /></span>}
        sub={run.inputs?.brief}
        actions={runner && <RunControls cancel={cancel.bind(null, org, runId)} active={!['completed', 'failed', 'cancelled'].includes(run.status)} />}
      />
      <div className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <span>Launched by {run.by}</span><span>Cost {money(Number(run.cost_cents))}</span>{run.project_name && <Link href={`/o/${org}/projects/${run.project_id}`} className="text-accent hover:underline">{run.project_name}</Link>}
        {d.chars.length > 0 && <span>Characters: {d.chars.map((c) => c.name).join(', ')}</span>}
      </div>
      {spendGate && <div className="mb-4 rounded-md border border-warn/30 bg-warn/[0.07] px-3 py-2 text-xs text-warn">This run is waiting for spend approval before it starts. <Link href={`/o/${org}/approvals`} className="underline">Open approvals</Link></div>}
      <GraphCanvas nodes={graph.nodes} edges={graph.edges} statuses={statuses} meta={Object.fromEntries(d.steps.map((s) => [s.node_id, s.model ? `${s.provider} · ${s.model}` : s.status.replace('_', ' ')]))} />

      <div className="mt-5 space-y-3">
        {order.map((nid) => {
          const n = graph.nodes.find((x) => x.id === nid)!;
          const s = steps.get(nid);
          if (!s) return null;
          const out = s.output ?? {};
          const media = (s.asset_ids as string[]).map((id) => d.assets.get(id)).filter(Boolean) as any[];
          return (
            <Panel key={nid} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><span className="text-[14px] font-semibold">{n.label}</span><span className="text-2xs text-faint">{NODE_DEFS[n.type].label}</span><Status s={s.status} />{s.live === false && <DemoTag label="Demonstration output" />}{s.live && <LiveTag live />}</div>
                <div className="flex items-center gap-3 text-2xs text-faint">
                  {s.provider && <span>{s.provider} · {s.model}</span>}{Number(s.cost_cents) > 0 && <span>{money(Number(s.cost_cents))}</span>}{s.attempt > 1 && <span>attempt {s.attempt}</span>}{s.finished_at && <span>{timeAgo(s.finished_at)}</span>}
                  {runner && ['completed', 'failed', 'rejected', 'skipped'].includes(s.status) && n.type !== 'brief' && !['cancelled'].includes(run.status) && <StepRegenerate run={regenerate.bind(null, org, runId, nid)} />}
                </div>
              </div>
              {s.error && <p className="mt-2 rounded-md border border-bad/30 bg-bad/10 px-2.5 py-1.5 text-xs text-bad">{s.error}</p>}
              {out.skipped && <p className="mt-2 text-xs text-muted">Skipped: {out.reason}</p>}
              {s.status === 'awaiting_approval' && <p className="mt-2 text-xs text-warn">Waiting for a creative decision. <Link href={`/o/${org}/approvals`} className="underline">Review in Approvals →</Link></p>}
              {out.text && n.type !== 'brief' && <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-bg p-3 font-sans text-xs leading-5">{out.text}</pre>}
              {n.type === 'brief' && <p className="mt-2 text-xs text-muted">{out.text}</p>}
              {out.references && <div className="mt-2 flex flex-wrap gap-1.5">{out.references.map((r: any) => <Badge key={r.id}>{r.name}: {r.title}</Badge>)}{!out.references.length && <span className="text-xs text-muted">No approved references found for the selected characters.</span>}</div>}
              {out.collectionId && <p className="mt-2 text-xs"><Link className="text-accent hover:underline" href={`/o/${org}/assets?collection=${out.collectionId}`}>Open export collection ({out.count} assets) →</Link></p>}
              {media.some((m) => m.kind === 'image' || m.kind === 'audio') && (
                <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
                  {media.filter((m) => m.kind === 'image').map((m) => <Link key={m.id} href={`/o/${org}/assets/${m.id}`}><Thumb src={m.storage_key ? `/api/files/${m.id}` : m.public_url} alt={m.title} className="aspect-[3/2]" demo={m.is_demo} /><div className="mt-1 flex items-center justify-between gap-1 text-2xs"><span className="truncate text-muted">{m.title}</span><Status s={m.status} /></div></Link>)}
                  {media.filter((m) => m.kind === 'audio').map((m) => <div key={m.id} className="col-span-2"><audio controls src={`/api/files/${m.id}`} className="h-9 w-full" /><div className="mt-1 text-2xs text-muted">{m.title}</div></div>)}
                </div>
              )}
            </Panel>
          );
        })}
      </div>
    </>
  );
}

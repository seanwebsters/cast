import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCtx, tx, can, staffOnly } from '@/lib/server/ctx';
import { isUuid } from '@/lib/db';
import { modelOptions } from '@/lib/ai/gateway';
import { estimateRun } from '@/lib/workflows/engine';
import { Badge, PageHeader, Panel, PanelHeader, Status, timeAgo } from '@/components/ui';
import { WorkflowEditor } from '@/components/workflow/Editor';
import type { Capability } from '@/lib/ai/types';
import type { WfGraph } from '@/lib/workflows/types';
import { LaunchForm } from '../LaunchForm';
import { launch, saveGraph } from '../actions';

export const metadata = { title: 'Workflow' };

export default async function WorkflowPage({ params, searchParams }: { params: Promise<{ org: string; id: string }>; searchParams: Promise<{ project?: string; brief?: string; chars?: string }> }) {
  const { org, id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const d = await tx(ctx, async (q) => {
    const w = await q.one(`select * from workflows where id = $1`, [id]);
    if (!w) return null;
    return {
      w,
      ips: await q.query(`select id, name from ips order by created_at`),
      characters: await q.query(`select id, name, ip_id from characters order by created_at`),
      projects: await q.query(`select id, name from projects order by name`),
      runs: await q.query(`select id, status, created_at, inputs from workflow_runs where workflow_id = $1 order by created_at desc limit 6`, [id]),
    };
  });
  if (!d) notFound();
  const g = { allowedProviders: ctx.org.settings.allowedProviders };
  const caps: Capability[] = ['text', 'image', 'video', 'audio.tts', 'audio.sfx'];
  const models = Object.fromEntries(caps.map((c) => [c, modelOptions(c, g).map(({ ref, label, providerName, status }) => ({ ref, label, providerName, status }))]));
  const est = estimateRun(d.w.graph as WfGraph, g);
  const threshold = ctx.org.settings.approvalSpendThresholdCents ?? 500;
  return (
    <>
      <PageHeader eyebrow={<Link href={`/o/${org}/workflows`} className="hover:underline">Workflow Engine</Link>} title={<span className="flex items-center gap-3">{d.w.name}{d.w.is_template && <Badge tone="accent">Template</Badge>}</span>} sub={d.w.description} />
      <WorkflowEditor initial={d.w.graph} save={saveGraph.bind(null, org, id)} models={models} canEdit={can(ctx, 'workflow.edit')} />
      <div className="mt-5 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Panel className="p-4">
          <div className="mb-3 text-[14px] font-semibold">Launch a run</div>
          {can(ctx, 'workflow.run') ? (
            <LaunchForm action={launch.bind(null, org, id)} ips={d.ips} characters={d.characters} projects={d.projects} estimate={est.total} threshold={threshold} lines={est.lines}
              defaults={{ brief: sp.brief, projectId: sp.project, characterIds: sp.chars?.split(',').filter(isUuid), ipId: d.w.ip_id ?? undefined }} />
          ) : <p className="text-xs text-muted">Your role can’t run workflows.</p>}
        </Panel>
        <Panel>
          <PanelHeader title="Runs of this workflow" />
          <div className="divide-y divide-line">{d.runs.map((r) => <Link key={r.id} href={`/o/${org}/workflows/runs/${r.id}`} className="block px-4 py-2.5"><div className="flex justify-between gap-2 text-[13px]"><span className="truncate">{r.inputs?.brief}</span><Status s={r.status} /></div><div className="text-2xs text-faint">{timeAgo(r.created_at)}</div></Link>)}{!d.runs.length && <p className="px-4 pb-4 text-xs text-muted">No runs yet.</p>}</div>
        </Panel>
      </div>
    </>
  );
}

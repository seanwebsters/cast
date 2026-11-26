import Link from 'next/link';
import { Plus, Workflow } from 'lucide-react';
import { getCtx, tx, can, staffOnly } from '@/lib/server/ctx';
import { Badge, btnClass, Field, money, PageHeader, Panel, PanelHeader, Status, timeAgo } from '@/components/ui';
import { ActionForm, Dialog, Submit, AutoRefresh } from '@/components/ui-client';
import { NODE_DEFS, type WfGraph } from '@/lib/workflows/types';
import { createWorkflow } from './actions';

export const metadata = { title: 'Workflow Engine' };

export default async function WorkflowsPage({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ project?: string }> }) {
  const { org } = await params;
  const { project } = await searchParams;
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const d = await tx(ctx, async (q) => ({
    workflows: await q.query(`select w.*, (select count(*) from workflow_runs r where r.workflow_id = w.id)::int as runs from workflows w order by w.is_template desc, w.created_at`),
    runs: await q.query(`select r.id, r.status, r.created_at, r.cost_cents, r.inputs, w.name, u.name as by from workflow_runs r join workflows w on w.id = r.workflow_id left join users u on u.id = r.created_by order by r.created_at desc limit 12`),
    jobs: await q.one(`select count(*) filter (where status = 'queued')::int as queued, count(*) filter (where status = 'running')::int as running, count(*) filter (where status = 'failed' and created_at > now() - interval '7 days')::int as failed, count(*) filter (where status = 'completed' and created_at > now() - interval '1 day')::int as done from jobs`),
  }));
  const active = d.runs.some((r) => ['queued', 'running'].includes(r.status));
  return (
    <>
      <AutoRefresh active={active} ms={4000} />
      <PageHeader
        title="Workflow Engine"
        sub="Visual, node-based production pipelines. Each stage picks its own model, inherits the IP’s rules, records cost and provenance, and can be reviewed, approved or regenerated on its own."
        actions={can(ctx, 'workflow.edit') && (
          <Dialog title="New workflow" trigger={<button className={btnClass('primary')}><Plus size={14} />New workflow</button>}>
            <>
              <ActionForm action={createWorkflow.bind(null, org)} className="space-y-3">
                <Field label="Name"><input name="name" required className="input" /></Field>
                <Field label="Start from"><select name="from" className="input"><option value="">Blank canvas</option>{d.workflows.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
                <Field label="Description"><input name="description" className="input" /></Field>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="is_template" />Save as a reusable production template</label>
                <div className="flex justify-end"><Submit>Create</Submit></div>
              </ActionForm>
            </>
          </Dialog>
        )}
      />
      {project && <p className="mb-4 rounded-md border border-accent/30 bg-accent/[0.06] px-3 py-2 text-xs">Choose a workflow to run for this project. The project will be pre-selected.</p>}
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="grid gap-4 md:grid-cols-2">
          {d.workflows.map((w) => {
            const g = w.graph as WfGraph;
            return (
              <Link key={w.id} href={`/o/${org}/workflows/${w.id}${project ? `?project=${project}` : ''}`} className="group">
                <Panel className="h-full p-4 transition-colors group-hover:border-faint/40">
                  <div className="flex items-start justify-between gap-2"><div className="flex items-center gap-2 text-[14px] font-semibold"><Workflow size={15} className="text-accent" />{w.name}</div>{w.is_template && <Badge tone="accent">Template</Badge>}</div>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted">{w.description}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1">
                    {g.nodes.slice(0, 7).map((n, i) => <span key={n.id} className="flex items-center gap-1 text-2xs text-muted">{i > 0 && <span className="text-faint">→</span>}<span className="rounded bg-fg/[0.06] px-1.5 py-0.5">{NODE_DEFS[n.type]?.label ?? n.type}</span></span>)}
                    {g.nodes.length > 7 && <span className="text-2xs text-faint">+{g.nodes.length - 7}</span>}
                  </div>
                  <div className="mt-3 text-2xs text-faint">{g.nodes.length} stages · {w.runs} runs</div>
                </Panel>
              </Link>
            );
          })}
        </div>
        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Background jobs" sub={ctxWorkerLabel()} />
            <div className="grid grid-cols-4 gap-2 px-4 pb-4 text-center">
              {[['Queued', d.jobs.queued], ['Running', d.jobs.running], ['Done 24h', d.jobs.done], ['Failed 7d', d.jobs.failed]].map(([l, n]) => <div key={l as string} className="rounded-md border border-line py-2"><div className="text-lg font-semibold tabular-nums">{n}</div><div className="text-2xs text-faint">{l}</div></div>)}
            </div>
          </Panel>
          <Panel>
            <PanelHeader title="Recent runs" />
            <div className="divide-y divide-line">
              {d.runs.map((r) => (
                <Link key={r.id} href={`/o/${org}/workflows/runs/${r.id}`} className="block px-4 py-2.5 hover:bg-fg/[0.02]">
                  <div className="flex items-center justify-between gap-2 text-[13px]"><span className="truncate font-medium">{r.name}</span><Status s={r.status} /></div>
                  <div className="mt-0.5 truncate text-2xs text-muted">{r.inputs?.brief}</div>
                  <div className="mt-0.5 text-2xs text-faint">{r.by} · {timeAgo(r.created_at)} · {money(Number(r.cost_cents))}</div>
                </Link>
              ))}
              {!d.runs.length && <p className="px-4 pb-4 text-xs text-muted">No runs yet. Open a workflow and launch it with a brief.</p>}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

function ctxWorkerLabel() {
  return process.env.DATABASE_URL && process.env.CAST_INLINE_WORKER !== '1' ? 'Processed by the CAST worker service' : 'Processed in-process (local mode). Use the worker service in production.';
}

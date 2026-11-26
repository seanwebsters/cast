import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft, ChevronRight, Workflow } from 'lucide-react';
import { getCtx, tx, can } from '@/lib/server/ctx';
import { isUuid } from '@/lib/db';
import { Avatar, Field, fmtDate, LinkButton, ModuleBadge, money, Panel, PanelHeader, Progress, Status, Thumb, timeAgo } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui-client';
import { assetSrc } from '@/lib/services/assets';
import { addTask, moveTask, requestRelease, updateProject } from '../actions';

export const metadata = { title: 'Project' };
const STAGES = ['todo', 'in_progress', 'review', 'done'] as const;
const STAGE_LABEL = { todo: 'To do', in_progress: 'In progress', review: 'Review', done: 'Done' };

export default async function ProjectPage({ params }: { params: Promise<{ org: string; id: string }> }) {
  const { org, id } = await params;
  if (!isUuid(id)) notFound();
  const ctx = await getCtx(org);
  if (ctx.role === 'collaborator' && !(ctx.scope.projectIds ?? []).includes(id)) notFound();
  const d = await tx(ctx, async (q) => {
    const p = await q.one(`select p.*, i.name as ip_name, i.slug as ip_slug, u.name as lead_name, u.avatar_hue from projects p left join ips i on i.id = p.ip_id left join users u on u.id = p.lead_id where p.id = $1`, [id]);
    if (!p) return null;
    const [tasks, assets, runs, approvals, chars, team, ai] = await Promise.all([
      q.query(`select t.*, u.name as assignee, u.avatar_hue from project_tasks t left join users u on u.id = t.assignee_id where t.project_id = $1 order by t.position`, [id]),
      q.query(`select id, title, kind, status, public_url, storage_key, is_demo from assets where project_id = $1 order by created_at desc limit 18`, [id]),
      q.query(`select r.id, r.status, r.created_at, r.cost_cents, w.name from workflow_runs r join workflows w on w.id = r.workflow_id where r.project_id = $1 order by r.created_at desc limit 8`, [id]),
      q.query(`select id, title, status, kind, created_at from approvals where subject_id = $1 order by created_at desc`, [id]),
      q.query(`select id, name, cover_url from characters where id = any($1::uuid[])`, [p.character_ids]),
      q.query(`select u.id, u.name from memberships m join users u on u.id = m.user_id order by u.name`),
      q.one(`select coalesce(sum(cost_cents),0)::float8 as cents, count(*)::int as n from workflow_runs where project_id = $1`, [id]),
    ]);
    return { p, tasks, assets, runs, approvals, chars, team, ai };
  });
  if (!d) notFound();
  const { p } = d;
  const edit = can(ctx, 'project.edit');
  const commercial = can(ctx, 'commercial.view');

  return (
    <>
      <div className="relative -mx-4 -mt-6 mb-6 h-[180px] overflow-hidden lg:-mx-8 lg:-mt-7">
        {p.cover_url && <img src={p.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/60 to-bg/10" />
        <div className="absolute bottom-5 left-4 right-4 lg:left-8 lg:right-8">
          <div className="mb-1 text-xs text-muted"><Link href={`/o/${org}/projects`} className="hover:underline">Projects</Link>{p.ip_name && <> / <Link href={`/o/${org}/ips/${p.ip_slug}`} className="hover:underline">{p.ip_name}</Link></>}</div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h1 className="text-[28px] font-semibold leading-8 tracking-tight">{p.name}</h1><div className="mt-2 flex flex-wrap items-center gap-2"><ModuleBadge m={p.module} /><Status s={p.status} /><span className="text-xs text-muted">{p.format}</span></div></div>
            <div className="flex gap-2">
              {can(ctx, 'workflow.run') && <LinkButton href={`/o/${org}/workflows?project=${id}`} variant="secondary"><Workflow size={14} />Run a workflow</LinkButton>}
              {edit && p.status !== 'released' && <form action={async () => { 'use server'; await requestRelease(org, id); }}><button className="h-8 rounded-md bg-accent px-3 text-[13px] font-medium text-white hover:bg-accent/90">Request release</button></form>}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
          <Panel className="p-4">
            <p className="text-[13.5px] leading-6 text-fg/90">{p.description}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div><div className="label">Progress</div><div className="flex items-center gap-2"><Progress value={p.progress} /><span className="text-xs tabular-nums">{p.progress}%</span></div></div>
              <div><div className="label">Due</div><div className="text-[13px]">{fmtDate(p.due_date, { dateStyle: 'medium' })}</div></div>
              <div><div className="label">Release</div><div className="text-[13px]">{fmtDate(p.release_date, { dateStyle: 'medium' })}</div></div>
              <div><div className="label">Lead</div><div className="flex items-center gap-1.5 text-[13px]">{p.lead_name && <Avatar name={p.lead_name} hue={p.avatar_hue} size={18} />}{p.lead_name ?? '—'}</div></div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Tasks" />
            <div className="grid gap-3 p-4 pt-1 md:grid-cols-4">
              {STAGES.map((s, si) => (
                <div key={s} className="rounded-lg bg-raised/40 p-2">
                  <div className="mb-2 px-1 text-2xs font-medium uppercase tracking-wider text-faint">{STAGE_LABEL[s]} · {d.tasks.filter((t) => t.stage === s).length}</div>
                  <div className="space-y-1.5">
                    {d.tasks.filter((t) => t.stage === s).map((t) => (
                      <div key={t.id} className="rounded-md border border-line bg-panel p-2">
                        <div className="text-[12.5px] leading-5">{t.title}</div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="flex items-center gap-1">{t.assignee && <Avatar name={t.assignee} hue={t.avatar_hue} size={16} />}<span className="text-2xs text-faint">{t.due_date ? fmtDate(t.due_date) : ''}</span></span>
                          {ctx.role !== 'viewer' && (
                            <span className="flex">
                              {si > 0 && <form action={moveTask.bind(null, org, id, t.id, STAGES[si - 1])}><button className="rounded p-0.5 text-faint hover:bg-fg/5 hover:text-fg" aria-label="Move back"><ChevronLeft size={13} /></button></form>}
                              {si < 3 && <form action={moveTask.bind(null, org, id, t.id, STAGES[si + 1])}><button className="rounded p-0.5 text-faint hover:bg-fg/5 hover:text-fg" aria-label="Move forward"><ChevronRight size={13} /></button></form>}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {edit && (
              <ActionForm action={addTask.bind(null, org, id)} reset className="flex flex-wrap gap-2 border-t border-line p-4">
                <input name="title" placeholder="Add a task…" className="input min-w-[200px] flex-1" />
                <select name="assignee_id" className="input w-40"><option value="">Unassigned</option>{d.team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
                <input type="date" name="due_date" className="input w-36" />
                <Submit size="sm" variant="secondary">Add</Submit>
              </ActionForm>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Assets" action={<Link className="text-xs text-accent hover:underline" href={`/o/${org}/assets?project=${id}`}>All →</Link>} />
            <div className="grid grid-cols-3 gap-2 p-4 pt-1 sm:grid-cols-6">
              {d.assets.map((a) => <Link key={a.id} href={`/o/${org}/assets/${a.id}`}><Thumb src={a.kind === 'image' ? assetSrc(a) : null} alt={a.title} className="aspect-square" demo={a.is_demo} /><div className="mt-1 truncate text-2xs text-muted">{a.title}</div></Link>)}
              {!d.assets.length && <p className="col-span-full text-xs text-muted">No assets yet.</p>}
            </div>
          </Panel>
        </div>

        <div className="space-y-5">
          {commercial && (
            <Panel className="p-4">
              <div className="label">Budget</div>
              <div className="flex items-baseline gap-2"><span className="text-xl font-semibold tabular-nums">{money(p.spent_cents)}</span><span className="text-xs text-muted">of {money(p.budget_cents)}</span></div>
              <Progress value={(Number(p.spent_cents) / Math.max(1, Number(p.budget_cents))) * 100} className="mt-2" tone={Number(p.spent_cents) > Number(p.budget_cents) ? 'bad' : 'accent'} />
              <p className="mt-2 text-2xs text-faint">Workflow AI cost attributed to this project: {money(d.ai?.cents)} across {d.ai?.n} runs.</p>
            </Panel>
          )}
          <Panel className="p-4">
            <div className="label">Characters</div>
            <div className="flex flex-wrap gap-2">{d.chars.map((c) => <Link key={c.id} href={`/o/${org}/characters/${c.id}`} className="flex items-center gap-1.5 rounded-full border border-line py-0.5 pl-0.5 pr-2.5 text-xs hover:border-faint"><img src={c.cover_url} alt="" className="h-5 w-5 rounded-full object-cover" />{c.name}</Link>)}</div>
          </Panel>
          <Panel>
            <PanelHeader title="Workflow runs" />
            <div className="divide-y divide-line">{d.runs.map((r) => <Link key={r.id} href={`/o/${org}/workflows/runs/${r.id}`} className="flex items-center justify-between gap-2 px-4 py-2 text-[13px]"><span className="truncate">{r.name}</span><span className="flex items-center gap-2"><span className="text-2xs text-faint">{timeAgo(r.created_at)}</span><Status s={r.status} /></span></Link>)}{!d.runs.length && <p className="px-4 pb-4 text-xs text-muted">No runs yet.</p>}</div>
          </Panel>
          <Panel>
            <PanelHeader title="Approvals" />
            <div className="divide-y divide-line">{d.approvals.map((a) => <div key={a.id} className="flex items-center justify-between gap-2 px-4 py-2 text-[13px]"><span className="truncate">{a.title}</span><Status s={a.status} /></div>)}{!d.approvals.length && <p className="px-4 pb-4 text-xs text-muted">None.</p>}</div>
          </Panel>
          {edit && (
            <Panel className="p-4">
              <div className="mb-3 text-[13px] font-semibold">Update project</div>
              <ActionForm action={updateProject.bind(null, org, id)} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Status"><select name="status" defaultValue={p.status} className="input">{['concept', 'development', 'production', 'review', 'paused', 'released'].map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
                  <Field label="Progress %"><input name="progress" type="number" min={0} max={100} defaultValue={p.progress} className="input" /></Field>
                  <Field label="Due"><input type="date" name="due_date" defaultValue={p.due_date ? new Date(p.due_date).toISOString().slice(0, 10) : ''} className="input" /></Field>
                  <Field label="Release"><input type="date" name="release_date" defaultValue={p.release_date ? new Date(p.release_date).toISOString().slice(0, 10) : ''} className="input" /></Field>
                </div>
                <Field label="Budget (USD)"><input name="budget" defaultValue={Number(p.budget_cents) / 100} className="input" /></Field>
                <Field label="Description"><textarea name="description" rows={3} defaultValue={p.description ?? ''} className="input" /></Field>
                <p className="text-2xs text-faint">Moving to “released” requires approval: use Request release.</p>
                <div className="flex justify-end"><Submit size="sm">Save</Submit></div>
              </ActionForm>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

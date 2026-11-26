import Link from 'next/link';
import { Plus } from 'lucide-react';
import { getCtx, tx, can, scopeClause } from '@/lib/server/ctx';
import { Avatar, btnClass, Field, fmtDate, ModuleBadge, MODULE, money, PageHeader, Panel, Progress, Status, Thumb, cx } from '@/components/ui';
import { ActionForm, Dialog, Submit } from '@/components/ui-client';
import { createProject } from './actions';

export const metadata = { title: 'Projects' };
const COLS = ['concept', 'development', 'production', 'review', 'released'] as const;

export default async function ProjectsPage({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ module?: string; view?: string; new?: string }> }) {
  const { org } = await params;
  const sp = await searchParams;
  const ctx = await getCtx(org);
  const d = await tx(ctx, async (q) => {
    const p: unknown[] = [];
    const scope = scopeClause(ctx, 'p.id', p);
    if (sp.module) p.push(sp.module);
    const projects = await q.query(
      `select p.*, i.name as ip_name, u.name as lead_name, u.avatar_hue, (select count(*) from assets a where a.project_id = p.id)::int as assets,
              (select count(*) from project_tasks t where t.project_id = p.id and t.stage <> 'done')::int as open_tasks
         from projects p left join ips i on i.id = p.ip_id left join users u on u.id = p.lead_id
        where ${scope} ${sp.module ? `and p.module = $${p.length}` : ''} order by p.progress desc`,
      p,
    );
    const ips = await q.query(`select id, name from ips order by created_at`);
    const chars = await q.query(`select id, name from characters order by name`);
    return { projects, ips, chars };
  });
  const board = sp.view !== 'list';
  const qs = (o: Record<string, string | undefined>) => '?' + new URLSearchParams(Object.entries({ module: sp.module, view: sp.view, ...o }).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <>
      <PageHeader title="Projects" sub="Every production across film, games, social, audio and consumer products, in one pipeline." actions={can(ctx, 'project.edit') && (
        <Dialog title="New project" wide defaultOpen={sp.new === '1'} trigger={<button className={btnClass('primary')}><Plus size={14} />New project</button>}>
          <>
            <ActionForm action={createProject.bind(null, org)} className="space-y-3">
              <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
                <Field label="Name"><input name="name" required className="input" placeholder="e.g. Calmlings Winter Special" /></Field>
                <Field label="Module"><select name="module" className="input">{Object.entries(MODULE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="IP"><select name="ip_id" className="input">{d.ips.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field>
                <Field label="Format"><input name="format" className="input" placeholder="e.g. 3 × 60s shorts" /></Field>
                <Field label="Department"><input name="department" defaultValue={ctx.department ?? ''} className="input" /></Field>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Budget (USD)"><input name="budget" inputMode="decimal" className="input" placeholder="25000" /></Field>
                <Field label="Due"><input type="date" name="due_date" className="input" /></Field>
                <Field label="Release"><input type="date" name="release_date" className="input" /></Field>
              </div>
              <div><span className="label">Characters</span><div className="flex flex-wrap gap-1.5">{d.chars.map((c) => <label key={c.id} className="flex items-center gap-1.5 rounded border border-line px-2 py-1 text-xs has-[:checked]:border-accent/50 has-[:checked]:bg-accent/10"><input type="checkbox" name="character_ids" value={c.id} />{c.name}</label>)}</div></div>
              <Field label="Description"><textarea name="description" rows={2} className="input" /></Field>
              <div className="flex justify-end"><Submit>Create project</Submit></div>
            </ActionForm>
          </>
        </Dialog>
      )} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-line p-0.5 text-xs">
          <Link href={qs({ view: undefined })} className={cx('rounded px-2.5 py-1', board ? 'bg-fg/10' : 'text-muted')}>Board</Link>
          <Link href={qs({ view: 'list' })} className={cx('rounded px-2.5 py-1', !board ? 'bg-fg/10' : 'text-muted')}>List</Link>
        </div>
        <div className="flex flex-wrap gap-1">
          <Link href={qs({ module: undefined })} className={cx('rounded-md px-2.5 py-1 text-xs', !sp.module ? 'bg-fg/10' : 'text-muted hover:text-fg')}>All</Link>
          {Object.entries(MODULE).map(([k, v]) => <Link key={k} href={qs({ module: k })} className={cx('rounded-md px-2.5 py-1 text-xs', sp.module === k ? 'bg-fg/10' : 'text-muted hover:text-fg')}>{v.label}</Link>)}
        </div>
      </div>

      {board ? (
        <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-5" style={{ minWidth: 0 }}>
          {COLS.map((col) => {
            const items = d.projects.filter((p) => p.status === col || (col === 'concept' && p.status === 'paused'));
            return (
              <div key={col} className="min-w-[220px]">
                <div className="mb-2 flex items-center gap-2 px-1"><Status s={col} /><span className="text-xs text-faint">{items.length}</span></div>
                <div className="space-y-2">
                  {items.map((p) => (
                    <Link key={p.id} href={`/o/${org}/projects/${p.id}`} className="block">
                      <Panel className="overflow-hidden transition-colors hover:border-faint/40">
                        <Thumb src={p.cover_url} alt="" className="aspect-[16/7] rounded-none" />
                        <div className="space-y-2 p-3">
                          <div className="text-[13px] font-medium leading-5">{p.name}</div>
                          <div className="flex items-center justify-between"><ModuleBadge m={p.module} />{p.lead_name && <Avatar name={p.lead_name} hue={p.avatar_hue} size={20} />}</div>
                          <div className="flex items-center gap-2"><Progress value={p.progress} /><span className="text-2xs tabular-nums text-muted">{p.progress}%</span></div>
                          <div className="flex justify-between text-2xs text-faint"><span>{p.open_tasks} open tasks</span><span>{p.release_date ? `Release ${fmtDate(p.release_date)}` : p.due_date ? `Due ${fmtDate(p.due_date)}` : ''}</span></div>
                        </div>
                      </Panel>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Panel className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead><tr className="border-b border-line text-left text-2xs uppercase tracking-wider text-faint"><th className="px-4 py-2 font-medium">Project</th><th className="font-medium">Module</th><th className="font-medium">Status</th><th className="font-medium">Progress</th><th className="font-medium">Budget</th><th className="font-medium">Release</th><th className="font-medium">Lead</th></tr></thead>
            <tbody className="divide-y divide-line">
              {d.projects.map((p) => (
                <tr key={p.id} className="hover:bg-fg/[0.02]">
                  <td className="px-4 py-2.5"><Link href={`/o/${org}/projects/${p.id}`} className="font-medium hover:underline">{p.name}</Link><div className="text-2xs text-faint">{p.format}</div></td>
                  <td><ModuleBadge m={p.module} /></td><td><Status s={p.status} /></td>
                  <td><div className="flex w-28 items-center gap-2"><Progress value={p.progress} /><span className="text-2xs text-muted">{p.progress}%</span></div></td>
                  <td className="tabular-nums text-muted">{money(p.spent_cents, { compact: true })} / {money(p.budget_cents, { compact: true })}</td>
                  <td className="text-muted">{fmtDate(p.release_date)}</td>
                  <td>{p.lead_name && <span className="flex items-center gap-1.5"><Avatar name={p.lead_name} hue={p.avatar_hue} size={20} /><span className="text-xs text-muted">{p.lead_name.split(' ')[0]}</span></span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
}

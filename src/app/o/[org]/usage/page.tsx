import { notFound } from 'next/navigation';
import { getCtx, tx, can } from '@/lib/server/ctx';
import { Badge, DemoTag, Field, fmtDate, money, PageHeader, Panel, PanelHeader, Progress, Status } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui-client';
import { CAPABILITY_LABEL } from '@/lib/ai/types';
import { setBudget } from '../admin/actions';

export const metadata = { title: 'Usage & Costs' };

export default async function UsagePage({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await getCtx(org);
  if (!can(ctx, 'usage.view')) notFound();
  const d = await tx(ctx, async (q) => ({
    totals: await q.one(`select coalesce(sum(cost_cents),0)::float8 as cents, count(*)::int as n, count(*) filter (where live)::int as live_n, coalesce(sum(cost_cents) filter (where live),0)::float8 as live_cents,
                                count(*) filter (where status = 'failed')::int as failed, count(*) filter (where status = 'blocked')::int as blocked, avg(latency_ms)::int as latency
                           from generations where created_at >= date_trunc('month', now())`),
    byDept: await q.query(`select b.department, b.monthly_limit_cents::float8 as limit, b.hard_stop, coalesce(sum(g.cost_cents),0)::float8 as spent, count(g.id)::int as n
                             from budgets b left join generations g on g.department = b.department and g.created_at >= date_trunc('month', now()) group by b.id order by spent desc`),
    byModel: await q.query(`select provider, model, capability, count(*)::int as n, coalesce(sum(cost_cents),0)::float8 as cents, bool_or(live) as any_live, bool_and(live) as all_live from generations where created_at >= date_trunc('month', now()) group by 1,2,3 order by cents desc`),
    projects: await q.query(`select name, department, budget_cents::float8 as budget, spent_cents::float8 as spent from projects order by spent_cents desc`),
    ledger: await q.query(`select g.*, u.name as user_name from generations g left join users u on u.id = g.user_id order by g.created_at desc limit 40`),
  }));
  const t = d.totals;
  return (
    <>
      <PageHeader title="Usage & Costs" sub="Every model call on CAST goes through the gateway and is recorded here: provider, model, purpose, cost, latency and outcome. Costs are estimates from list prices." actions={t.n > t.live_n && <DemoTag label={`${t.n - t.live_n} demonstration records this month`} />} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[['AI spend (month)', money(t.cents)], ['Live spend', money(t.live_cents)], ['Generations', t.n.toLocaleString('en-GB')], ['Avg latency', t.latency ? `${(t.latency / 1000).toFixed(1)}s` : '—'], ['Failed / blocked', `${t.failed} / ${t.blocked}`]].map(([l, v]) => (
          <Panel key={l} className="p-4"><div className="text-xs text-muted">{l}</div><div className="mt-1 text-2xl font-semibold tabular-nums">{v}</div></Panel>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel>
          <PanelHeader title="Department budgets" sub="Hard-stop budgets block new generations once exhausted" />
          <div className="space-y-3 px-4 pb-4">
            {d.byDept.map((b) => {
              const pct = (b.spent / Math.max(1, b.limit)) * 100;
              return (
                <div key={b.department}>
                  <div className="mb-1 flex items-center justify-between text-[13px]"><span className="flex items-center gap-2">{b.department}{b.hard_stop && <Badge tone="bad">hard stop</Badge>}</span><span className="tabular-nums text-muted">{money(b.spent)} / {money(b.limit)}</span></div>
                  <Progress value={pct} tone={pct > 90 ? 'bad' : pct > 70 ? 'warn' : 'accent'} />
                </div>
              );
            })}
          </div>
          {can(ctx, 'admin.billing') && (
            <ActionForm action={setBudget.bind(null, org)} reset className="flex flex-wrap items-end gap-2 border-t border-line p-4">
              <Field label="Department" className="flex-1"><input name="department" list="depts" className="input" /></Field>
              <datalist id="depts">{d.byDept.map((b) => <option key={b.department} value={b.department} />)}</datalist>
              <Field label="Monthly limit (USD)" className="w-36"><input name="limit" inputMode="decimal" className="input" /></Field>
              <label className="mb-2 flex items-center gap-1.5 text-xs"><input type="checkbox" name="hard_stop" />Hard stop</label>
              <Submit size="sm" variant="secondary">Set budget</Submit>
            </ActionForm>
          )}
        </Panel>
        <Panel>
          <PanelHeader title="By provider and model" sub="This month" />
          <table className="w-full text-[13px]">
            <tbody className="divide-y divide-line">
              {d.byModel.map((m, i) => (
                <tr key={i}><td className="px-4 py-2">{m.provider} · <span className="text-muted">{m.model}</span></td><td className="text-xs text-muted">{CAPABILITY_LABEL[m.capability as keyof typeof CAPABILITY_LABEL] ?? m.capability}</td><td className="text-right tabular-nums text-muted">{m.n}</td><td className="px-4 text-right tabular-nums">{money(m.cents)}</td><td className="pr-4">{m.all_live ? <Badge tone="ok">live</Badge> : m.any_live ? <Badge>mixed</Badge> : <DemoTag />}</td></tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel className="xl:col-span-2">
          <PanelHeader title="Cost allocation by project" sub="Production budgets, including AI cost attributed by workflow runs" />
          <div className="grid gap-x-8 gap-y-3 px-4 pb-4 md:grid-cols-2">
            {d.projects.map((p) => (
              <div key={p.name}><div className="mb-1 flex justify-between text-[13px]"><span className="truncate">{p.name} <span className="text-2xs text-faint">{p.department}</span></span><span className="shrink-0 tabular-nums text-muted">{money(p.spent, { compact: true })} / {money(p.budget, { compact: true })}</span></div><Progress value={(p.spent / Math.max(1, p.budget)) * 100} /></div>
            ))}
          </div>
        </Panel>
        <Panel className="overflow-x-auto xl:col-span-2">
          <PanelHeader title="Generation history" sub={`Prompts are kept for ${ctx.org.settings.retentionDays ?? 365} days, then redacted by the retention job`} />
          <table className="w-full min-w-[900px] text-[12.5px]">
            <thead><tr className="border-y border-line text-left text-2xs uppercase tracking-wider text-faint"><th className="px-4 py-2 font-medium">When</th><th className="font-medium">Who</th><th className="font-medium">Purpose</th><th className="font-medium">Model</th><th className="font-medium">Status</th><th className="text-right font-medium">Latency</th><th className="px-4 text-right font-medium">Cost</th></tr></thead>
            <tbody className="divide-y divide-line">
              {d.ledger.map((g) => (
                <tr key={g.id}>
                  <td className="whitespace-nowrap px-4 py-2 text-muted">{fmtDate(g.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                  <td>{g.user_name ?? 'system'}</td>
                  <td className="max-w-[260px] truncate text-muted" title={g.error ?? g.prompt ?? ''}>{g.purpose}{g.error && <span className="text-bad"> · {g.error}</span>}</td>
                  <td className="whitespace-nowrap">{g.provider} · <span className="text-muted">{g.model}</span> {!g.live && g.status === 'succeeded' && <DemoTag className="ml-1" />}</td>
                  <td><Status s={g.status} /></td>
                  <td className="text-right tabular-nums text-muted">{g.latency_ms ? `${(g.latency_ms / 1000).toFixed(1)}s` : '—'}</td>
                  <td className="px-4 text-right tabular-nums">{money(Number(g.cost_cents))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </>
  );
}

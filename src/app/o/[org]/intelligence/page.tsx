import Link from 'next/link';
import { ArrowRight, BookOpen, ShieldCheck, Sparkles, Users, Workflow, AlertTriangle, CheckSquare } from 'lucide-react';
import { getCtx, tx, can, staffOnly } from '@/lib/server/ctx';
import { isUuid } from '@/lib/db';
import { hasLive } from '@/lib/ai/gateway';
import { Avatar, Badge, btnClass, DemoTag, LiveTag, MODULE, Panel, timeAgo, cx } from '@/components/ui';
import { Markdown } from '@/components/Markdown';
import { ActionButton, Composer } from './ui';
import { ask, createProjectFromPlan, reviewLatest } from './actions';

export const metadata = { title: 'CAST Intelligence' };

const EXAMPLES = [
  'Develop a Christmas campaign featuring Blue, Apricus and Kintsugi',
  'Create a 30-second animated short consistent with our brand',
  'Develop a mobile game concept based on Calmlings',
  'Turn Mångata into a premium plush collection',
  'Identify inconsistencies across our latest creative assets',
  'Create a new character that fits within Calm Island',
  'Develop a franchise expansion strategy for Calmlings',
];

export default async function IntelligencePage({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ c?: string; q?: string }> }) {
  const { org } = await params;
  const sp = await searchParams;
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const convId = isUuid(sp.c) ? sp.c : null;
  const d = await tx(ctx, async (q) => ({
    ips: await q.query(`select id, name from ips order by created_at`),
    convs: await q.query(`select id, title, created_at from conversations where user_id = $1 order by created_at desc limit 20`, [ctx.user.id]),
    conv: convId ? await q.one(`select * from conversations where id = $1 and user_id = $2`, [convId, ctx.user.id]) : null,
    msgs: convId ? await q.query(`select * from messages where conversation_id = $1 order by created_at`, [convId]) : [],
  }));
  const live = hasLive('text', { allowedProviders: ctx.org.settings.allowedProviders });
  const base = `/o/${org}`;
  const askBound = ask.bind(null, org);

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <aside className="hidden lg:block">
        <Link href={`${base}/intelligence`} className={btnClass('secondary', 'sm', 'w-full')}><Sparkles size={13} />New request</Link>
        <div className="label mt-5">History</div>
        <div className="space-y-0.5">
          {d.convs.map((c) => <Link key={c.id} href={`${base}/intelligence?c=${c.id}`} className={cx('block truncate rounded px-2 py-1.5 text-xs', c.id === convId ? 'bg-fg/[0.07] text-fg' : 'text-muted hover:text-fg')}>{c.title}</Link>)}
          {!d.convs.length && <p className="px-2 text-2xs text-faint">No requests yet.</p>}
        </div>
      </aside>

      <div className="mx-auto w-full max-w-[860px]">
        {!d.conv ? (
          <div className="pb-6 pt-8">
            <Sparkles size={30} strokeWidth={1.25} className="text-accent" />
            <h1 className="mt-3 text-[28px] font-semibold tracking-tight">CAST Intelligence</h1>
            <p className="mt-1 max-w-2xl text-[14px] text-muted">Ask for anything across your IP. CAST retrieves your approved creative materials, characters, rules and production history, proposes an execution plan, and lets you launch the right workflow. Nothing is published, spent or changed without your approval.</p>
            <div className="mt-3 flex items-center gap-2 text-xs">{live ? <Badge tone="ok">Language model connected</Badge> : <DemoTag label="No language model connected: demonstration planner" />}</div>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {EXAMPLES.map((e) => <Link key={e} href={`${base}/intelligence?q=${encodeURIComponent(e)}`} className="rounded-lg border border-line bg-panel px-3 py-2.5 text-[13px] text-muted transition-colors hover:border-faint/50 hover:text-fg">{e}</Link>)}
            </div>
          </div>
        ) : (
          <div className="space-y-6 pb-6">
            {d.msgs.map((m) => m.role === 'user' ? (
              <div key={m.id} className="flex justify-end"><div className="flex max-w-[80%] items-start gap-2.5"><div className="rounded-xl rounded-tr-sm bg-raised px-3.5 py-2.5 text-[13.5px]">{m.content}</div><Avatar name={ctx.user.name} hue={ctx.user.avatar_hue} size={26} /></div></div>
            ) : (
              <AssistantMessage key={m.id} m={m} org={org} canProject={can(ctx, 'project.edit')} canRun={can(ctx, 'workflow.run')} canGenerate={can(ctx, 'generate')} />
            ))}
          </div>
        )}
        <div className="sticky bottom-0 -mx-2 bg-gradient-to-t from-bg via-bg to-bg/0 px-2 pb-4 pt-6">
          <Composer action={askBound} ips={d.ips} conversationId={d.conv?.id} initial={sp.q} autoSubmit={!!sp.q && !convId} defaultIp={d.conv?.ip_id ?? d.ips[0]?.id} />
          <p className="mt-1.5 text-center text-2xs text-faint">Plans are proposals. Launching work goes through cost estimates and approval gates.</p>
        </div>
      </div>
    </div>
  );
}

function AssistantMessage({ m, org, canProject, canRun, canGenerate }: { m: any; org: string; canProject: boolean; canRun: boolean; canGenerate: boolean }) {
  const p = m.plan ?? {};
  const refs: any[] = m.refs ?? [];
  const base = `/o/${org}`;
  const launchHref = p.workflowId ? `${base}/workflows/${p.workflowId}?brief=${encodeURIComponent(p.workflowBrief ?? '')}&chars=${(p.characterIds ?? []).join(',')}` : null;
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent/15 text-accent"><Sparkles size={14} /></span>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-2xs text-faint"><span className="font-medium text-fg">CAST Intelligence</span><LiveTag live={m.live} />{p.model && <span>{p.model}</span>}<span>{timeAgo(m.created_at)}</span></div>
        {p.summary && <div className="text-[15px] font-medium">{p.summary}</div>}
        <Markdown text={m.content} />

        <details className="rounded-lg border border-line bg-panel">
          <summary className="cursor-pointer px-3 py-2 text-xs text-muted"><ShieldCheck size={12} className="mr-1 inline text-ok" />Approved context used: {refs.filter((r) => r.type === 'rule').length} rules · {refs.filter((r) => r.type === 'character').length} characters · {refs.filter((r) => r.type === 'knowledge').length} knowledge passages</summary>
          <div className="space-y-2 border-t border-line px-3 py-2.5">
            <div className="flex flex-wrap gap-1.5">{refs.filter((r) => r.type === 'character').map((r, i) => <Badge key={i} tone="accent"><Users size={10} />{r.title}</Badge>)}</div>
            <div className="flex flex-wrap gap-1.5">{refs.filter((r) => r.type === 'knowledge').map((r, i) => <Badge key={i}><BookOpen size={10} />{r.title} <span className="font-mono text-faint">{r.score?.toFixed(2)}</span></Badge>)}</div>
            <ul className="space-y-0.5">{refs.filter((r) => r.type === 'rule').map((r, i) => <li key={i} className="text-2xs text-muted">· [{r.severity}] {r.title}</li>)}</ul>
          </div>
        </details>

        {p.steps?.length > 0 && (
          <Panel>
            <div className="border-b border-line px-4 py-2.5 text-[13px] font-semibold">Execution plan</div>
            <ol className="divide-y divide-line">
              {p.steps.map((s: any, i: number) => (
                <li key={i} className="flex gap-3 px-4 py-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-fg/[0.07] text-2xs font-semibold">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium">{s.title}{MODULE[s.module] ? <Badge tone={MODULE[s.module].tone}>{MODULE[s.module].label}</Badge> : <Badge>{s.module}</Badge>}</div>
                    <p className="mt-0.5 text-xs leading-5 text-muted">{s.detail}</p>
                    {s.deliverables?.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1">{s.deliverables.map((x: string, j: number) => <span key={j} className="rounded bg-fg/[0.05] px-1.5 py-0.5 text-2xs text-muted">{x}</span>)}</div>}
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        )}

        {(p.approvals?.length > 0 || p.risks?.length > 0) && (
          <div className="grid gap-3 sm:grid-cols-2">
            {p.approvals?.length > 0 && <div className="rounded-lg border border-line p-3"><div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium"><CheckSquare size={13} className="text-accent" />Human approvals required</div><ul className="space-y-1">{p.approvals.map((a: string, i: number) => <li key={i} className="text-xs text-muted">· {a}</li>)}</ul></div>}
            {p.risks?.length > 0 && <div className="rounded-lg border border-line p-3"><div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium"><AlertTriangle size={13} className="text-warn" />Brand risks to watch</div><ul className="space-y-1">{p.risks.map((a: string, i: number) => <li key={i} className="text-xs text-muted">· {a}</li>)}</ul></div>}
          </div>
        )}

        <div className="flex flex-wrap items-start gap-2">
          {launchHref && canRun && <Link href={launchHref} className={btnClass('primary', 'sm')}><Workflow size={13} />Review & launch workflow<ArrowRight size={12} /></Link>}
          {p.newProject && canProject && <ActionButton run={createProjectFromPlan.bind(null, org, m.id)}>Create project “{p.newProject.name}”</ActionButton>}
          {p.intent === 'inconsistency' && canGenerate && <ActionButton run={reviewLatest.bind(null, org)} variant="primary">Run consistency review on latest assets</ActionButton>}
          {p.intent === 'consumer' && <Link href={`${base}/production/consumer`} className={btnClass('secondary', 'sm')}>Open Consumer Products Studio</Link>}
          {p.intent === 'game' && <Link href={`${base}/production/game`} className={btnClass('secondary', 'sm')}>Open Game Studio</Link>}
          {p.intent === 'character' && <Link href={`${base}/characters`} className={btnClass('secondary', 'sm')}>Open Character Studio</Link>}
        </div>
      </div>
    </div>
  );
}

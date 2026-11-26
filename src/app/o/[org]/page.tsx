import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowUpRight, CalendarDays, CheckCircle2, Clock3, Coins, Images, Layers, Plus, Rocket, Sparkles, Wand2, XCircle, Lightbulb, ArrowRight, Play } from 'lucide-react';
import { getCtx, tx } from '@/lib/server/ctx';
import { Avatar, Badge, DemoTag, fmtDate, ModuleBadge, money, Panel, PanelHeader, PanelLink, Progress, Status, Thumb, timeAgo, cx } from '@/components/ui';
import { RangeSelect } from './RangeSelect';
import { CHARACTER_HOURS, HOURLY_RATE_CENTS } from '@/lib/metrics';

export const metadata = { title: 'Command Centre' };

export default async function CommandCentre({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ range?: string }> }) {
  const { org } = await params;
  const range = Math.min(365, Math.max(7, Number((await searchParams).range ?? 30) || 30));
  const ctx = await getCtx(org);
  if (ctx.role === 'collaborator') redirect(`/o/${org}/projects`);
  const base = `/o/${org}`;

  const d = await tx(ctx, async (q) => {
    const [kpi] = await q.query(
      `select
         (select count(*) from projects where status in ('development','production','review'))::int as in_production,
         (select count(distinct module) from projects where status in ('development','production','review'))::int as formats,
         (select count(*) from assets where created_at >= now() - make_interval(days => $1::int))::int as assets_now,
         (select count(*) from assets where created_at >= now() - make_interval(days => $1::int * 2) and created_at < now() - make_interval(days => $1::int))::int as assets_prev,
         (select coalesce(sum(cost_cents),0) from generations where status = 'succeeded' and created_at >= now() - make_interval(days => $1::int))::float8 as ai_spend,
         (select count(*) from generations where status = 'succeeded' and created_at >= now() - make_interval(days => $1::int))::int as gens,
         (select bool_or(not live) from generations where created_at >= now() - make_interval(days => $1::int)) as has_demo_usage,
         (select coalesce(sum(spent_cents),0) from projects)::float8 as spent,
         (select coalesce(sum(budget_cents),0) from projects)::float8 as budget`,
      [range],
    );
    const saved = await q.query<{ capability: string; n: number }>(
      `select capability, count(*)::int as n from generations where status = 'succeeded' and created_at >= now() - make_interval(days => $1::int) group by capability`,
      [range],
    );
    const ips = await q.query(
      `select i.id, i.slug, i.name, i.tagline, i.status, i.cover_url,
              (select count(*) from characters c where c.ip_id = i.id)::int as characters,
              (select count(*) from worlds w where w.ip_id = i.id)::int as worlds,
              (select count(*) from projects p where p.ip_id = i.id)::int as projects
         from ips i order by i.created_at limit 3`,
    );
    const pipeline = await q.query(`select id, name, module, progress, cover_url, status from projects where status in ('development','production','review') order by progress desc limit 4`);
    const assets = await q.query(`select id, title, kind, public_url, storage_key, is_demo, status from assets where kind in ('image','video') order by created_at desc limit 6`);
    const releases = await q.query(`select id, name, module, release_date from projects where release_date >= current_date order by release_date limit 4`);
    const approvals = await q.query(`select id, title, thumb_url, status, kind, created_at from approvals where status in ('pending','approved','rejected') order by (status = 'pending') desc, coalesce(decided_at, created_at) desc limit 5`);
    const pendingCount = (await q.one<{ n: number }>(`select count(*)::int as n from approvals where status = 'pending'`))!.n;
    const activity = await q.query(
      `select a.summary, a.created_at, u.name, u.avatar_hue from audit_log a left join users u on u.id = a.actor_id where a.actor_id is not null order by a.created_at desc limit 6`,
    );
    const daily = await q.query<{ day: string; n: number; cost: number }>(
      `select to_char(d, 'YYYY-MM-DD') as day, coalesce(g.n,0)::int as n, coalesce(g.cost,0)::float8 as cost
         from generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d
         left join (select date_trunc('day', created_at) as day, count(*) as n, sum(cost_cents) as cost from generations where status = 'succeeded' group by 1) g on g.day = d
        order by d`,
      [Math.min(range, 30)],
    );
    // Opportunity signals
    const coverage = await q.query(
      `select c.name, c.slug, array_remove(array_agg(distinct p.module), null) as modules
         from characters c left join projects p on c.id = any(p.character_ids) group by c.id order by c.name`,
    );
    const stale = (await q.one<{ n: number }>(`select count(*)::int as n from assets where status = 'in_review' and created_at < now() - interval '2 days'`))!.n;
    return { kpi, saved, ips, pipeline, assets, releases, approvals, pendingCount, activity, daily, coverage, stale };
  });

  const hours = d.saved.reduce((s, r) => s + r.n * (CHARACTER_HOURS[r.capability] ?? 0.25), 0);
  const savings = hours * HOURLY_RATE_CENTS - d.kpi.ai_spend;
  const assetDelta = d.kpi.assets_prev ? Math.round(((d.kpi.assets_now - d.kpi.assets_prev) / d.kpi.assets_prev) * 100) : null;
  const maxDay = Math.max(1, ...d.daily.map((x) => x.n));

  const opportunities: { title: string; body: string; q: string }[] = [];
  const month = new Date().getMonth();
  if (month >= 9 || month === 0) opportunities.push({ title: 'Winter holiday Sleep Story', body: 'Holiday Campaign is in review. Extend it into a seasonal Sleep Story narrated by Mångata for the Calm app.', q: 'Develop a Christmas Sleep Story narrated by Mångata that extends our Holiday Campaign' });
  for (const c of d.coverage) {
    if (opportunities.length >= 3) break;
    const missing = ['game', 'consumer', 'audio', 'social'].filter((m) => !(c.modules as string[]).includes(m));
    if (missing.includes('consumer') && c.slug !== 'blue') { opportunities.push({ title: `${c.name} has no product line`, body: `${c.name} appears in ${(c.modules as string[]).length} formats but no consumer products. Explore a premium plush or sleep accessory.`, q: `Turn ${c.name} into a premium plush collection` }); continue; }
    if (missing.includes('game')) opportunities.push({ title: `Bring ${c.name} into Garden Grove`, body: `${c.name} doesn’t appear in any game project yet. A practice-based mini-game would extend their story.`, q: `Design a Garden Grove mini-game featuring ${c.name}` });
  }
  if (d.stale > 0) opportunities.push({ title: `${d.stale} assets waiting over 2 days`, body: 'Run a consistency review across assets in review to unblock approvals.', q: 'Identify inconsistencies across our latest creative assets' });

  const kpis = [
    { icon: Rocket, label: 'Projects in production', value: String(d.kpi.in_production), delta: `${d.kpi.formats} formats`, up: true },
    { icon: Images, label: 'Assets created', value: d.kpi.assets_now.toLocaleString('en-GB'), delta: assetDelta == null ? '—' : `${assetDelta >= 0 ? '+' : ''}${assetDelta}%`, up: (assetDelta ?? 0) >= 0 },
    { icon: Layers, label: 'Production time saved', value: `${Math.round(hours)} hrs`, delta: `≈ ${(hours / 40).toFixed(1)} weeks`, up: true, est: true },
    { icon: Coins, label: 'Estimated cost savings', value: money(savings, { compact: true }), delta: `AI spend ${money(d.kpi.ai_spend)}`, up: true, est: true },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[28px] font-semibold leading-8 tracking-tight">Command Centre</h1>
          <p className="mt-1 text-[13.5px] text-muted">{ctx.org.name} · Creative production, IP development and commercialisation.</p>
        </div>
        <div className="flex items-center gap-2">
          {d.kpi.has_demo_usage && <DemoTag label="Includes demonstration data" />}
          <RangeSelect value={range} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((k) => (
          <Panel key={k.label} className="flex items-center gap-4 p-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-raised text-muted"><k.icon size={20} strokeWidth={1.5} /></div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs text-muted">{k.label}{k.est && <span title="Estimate: generations × typical manual hours per task (image 0.75h, writing 0.5h, voice 0.6h, review 0.25h) at a blended $65/h, minus AI spend." className="cursor-help text-faint">ⓘ</span>}</div>
              <div className="mt-0.5 flex items-baseline justify-between gap-2">
                <span className="text-[26px] font-semibold tabular-nums tracking-tight">{k.value}</span>
                <span className={cx('truncate text-xs font-medium', k.up ? 'text-ok' : 'text-bad')}>{k.delta}</span>
              </div>
            </div>
          </Panel>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.15fr_1fr]">
        <Panel>
          <PanelHeader title="IP Portfolio" action={<PanelLink href={`${base}/ips`}>View all</PanelLink>} />
          <div className="flex gap-3 p-4 pt-1">
            {d.ips.map((ip) => (
              <Link key={ip.id} href={`${base}/ips/${ip.slug}`} className="group relative block h-[248px] min-w-0 flex-1 overflow-hidden rounded-lg border border-line">
                {ip.cover_url && <img src={ip.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]" />}
                <div className="scrim absolute inset-0" />
                <div className="absolute inset-0 bg-gradient-to-r from-black/45 via-transparent to-transparent" />
                <div className="absolute left-5 top-5 max-w-[60%]">
                  <div className="text-[30px] font-bold leading-none tracking-tight text-white drop-shadow">{ip.name}<sup className="ml-0.5 text-[10px] font-medium">™</sup></div>
                  <div className="mt-2 text-[13px] leading-5 text-white/85">{ip.tagline}</div>
                </div>
                <div className="absolute inset-x-4 bottom-3.5 flex items-center gap-1.5">
                  {[`${ip.characters} Characters`, `${ip.worlds} Worlds`, `${ip.projects} Projects`].map((t) => <span key={t} className="rounded-full border border-white/15 bg-black/45 px-2.5 py-0.5 text-2xs text-white/90 backdrop-blur">{t}</span>)}
                  <span className="ml-auto rounded-full border border-ok/30 bg-black/45 px-2.5 py-0.5 text-2xs capitalize text-ok backdrop-blur">{ip.status}</span>
                </div>
                <DemoTag className="absolute right-3 top-3 bg-black/50" />
              </Link>
            ))}
            <Link href={`${base}/ips?new=1`} className="flex w-[104px] shrink-0 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line text-muted transition-colors hover:border-faint hover:text-fg">
              <Plus size={20} strokeWidth={1.5} /><span className="text-xs">New IP</span>
            </Link>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Production Pipeline" action={<PanelLink href={`${base}/projects`}>View pipeline</PanelLink>} />
          <div className="divide-y divide-line px-4 pb-3">
            {d.pipeline.map((p) => (
              <Link key={p.id} href={`${base}/projects/${p.id}`} className="flex items-center gap-3 py-3 hover:opacity-90">
                <Thumb src={p.cover_url} alt="" className="h-11 w-[72px] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px]"><span className="font-semibold">{({ film: 'Animation', game: 'Game', social: 'Social', audio: 'Audio', consumer: 'Merchandise' } as any)[p.module]}</span><span className="text-muted"> – {p.name}</span></div>
                </div>
                <div className="hidden w-32 sm:block"><Progress value={p.progress} /></div>
                <span className="w-9 text-right text-xs tabular-nums text-muted">{p.progress}%</span>
              </Link>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 2xl:grid-cols-[1.2fr_0.9fr_0.9fr]">
        <Panel className="lg:col-span-2 2xl:col-span-1">
          <PanelHeader title="Recent Creative Assets" action={<PanelLink href={`${base}/assets`}>View library</PanelLink>} />
          <div className="grid grid-cols-3 gap-2 p-4 pt-1 sm:grid-cols-6 2xl:grid-cols-3">
            {d.assets.slice(0, 6).map((a) => (
              <Link key={a.id} href={`${base}/assets/${a.id}`} className="group">
                <Thumb src={a.storage_key ? `/api/files/${a.id}` : a.public_url} alt={a.title} className="aspect-[4/5]" demo={a.is_demo}>
                  {a.kind === 'video' && <span className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60"><Play size={11} className="fill-white text-white" /></span>}
                </Thumb>
              </Link>
            ))}
          </div>
        </Panel>
        <Panel>
          <PanelHeader title="Upcoming Releases" />
          <div className="space-y-1 px-4 pb-4">
            {d.releases.map((r) => (
              <Link key={r.id} href={`${base}/projects/${r.id}`} className="flex items-center gap-3 rounded py-1.5 hover:bg-fg/[0.03]">
                <CalendarDays size={15} className="text-faint" />
                <span className="w-12 text-[13px] tabular-nums">{fmtDate(r.release_date)}</span>
                <span className="min-w-0 flex-1 truncate text-[13px]">{r.name}</span>
                <ModuleBadge m={r.module} />
              </Link>
            ))}
            {!d.releases.length && <p className="py-4 text-xs text-muted">No scheduled releases.</p>}
          </div>
        </Panel>
        <Panel>
          <PanelHeader title="Creative Approvals" action={<span className="rounded-md bg-fg/[0.07] px-2 py-0.5 text-xs font-semibold tabular-nums">{d.pendingCount}</span>} />
          <div className="space-y-1 px-4 pb-4">
            {d.approvals.map((a) => (
              <Link key={a.id} href={`${base}/approvals`} className="flex items-center gap-3 rounded py-1 hover:bg-fg/[0.03]">
                <Thumb src={a.thumb_url} alt="" className="h-8 w-12 shrink-0" />
                <span className="min-w-0 flex-1 truncate text-[13px]">{a.title}</span>
                {a.status === 'approved' ? <CheckCircle2 size={17} className="text-ok" /> : a.status === 'rejected' ? <XCircle size={17} className="text-bad" /> : <Clock3 size={17} className="text-muted" />}
              </Link>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Panel>
          <PanelHeader title="AI Generation Activity" sub={`${d.kpi.gens.toLocaleString('en-GB')} generations · ${money(d.kpi.ai_spend)} in the last ${range} days`} action={<PanelLink href={`${base}/usage`}>Usage</PanelLink>} />
          <div className="flex h-[120px] items-end gap-[3px] px-4 pb-4 pt-2">
            {d.daily.map((x) => (
              <div key={x.day} className="group relative flex-1" title={`${fmtDate(x.day)} · ${x.n} generations · ${money(x.cost)}`}>
                <div className="w-full rounded-sm bg-accent/70 transition-colors group-hover:bg-accent" style={{ height: `${Math.max(3, (x.n / maxDay) * 96)}px` }} />
              </div>
            ))}
          </div>
        </Panel>
        <Panel>
          <PanelHeader title="Production Expenditure" sub="All active projects, committed to date" action={<PanelLink href={`${base}/usage`}>Budgets</PanelLink>} />
          <div className="px-4 pb-4">
            <div className="flex items-baseline gap-2"><span className="text-2xl font-semibold tabular-nums">{money(d.kpi.spent, { compact: true })}</span><span className="text-xs text-muted">of {money(d.kpi.budget, { compact: true })} budgeted</span></div>
            <Progress value={(d.kpi.spent / Math.max(1, d.kpi.budget)) * 100} className="mt-3" />
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-md border border-line p-2"><div className="text-muted">AI spend ({range}d)</div><div className="mt-0.5 font-semibold tabular-nums">{money(d.kpi.ai_spend)}</div></div>
              <div className="rounded-md border border-line p-2"><div className="text-muted">Remaining</div><div className="mt-0.5 font-semibold tabular-nums">{money(d.kpi.budget - d.kpi.spent, { compact: true })}</div></div>
            </div>
          </div>
        </Panel>
        <Panel>
          <PanelHeader title="Team Activity" action={<PanelLink href={`${base}/team`}>Team</PanelLink>} />
          <div className="space-y-2.5 px-4 pb-4">
            {d.activity.map((a, i) => (
              <div key={i} className="flex items-start gap-2.5">
                <Avatar name={a.name ?? 'System'} hue={a.avatar_hue ?? 220} size={22} />
                <div className="min-w-0 flex-1 text-[12.5px] leading-5"><span className="font-medium">{a.name?.split(' ')[0]}</span> <span className="text-muted">{a.summary}</span></div>
                <span className="shrink-0 text-2xs text-faint">{timeAgo(a.created_at)}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {opportunities.length > 0 && (
        <Panel>
          <PanelHeader title="Suggested Creative Opportunities" sub="Signals from your portfolio coverage, calendar and review queue" />
          <div className="grid grid-cols-1 gap-3 p-4 pt-1 md:grid-cols-3">
            {opportunities.slice(0, 3).map((o) => (
              <Link key={o.title} href={`${base}/intelligence?q=${encodeURIComponent(o.q)}`} className="group rounded-lg border border-line bg-raised/40 p-3.5 transition-colors hover:border-accent/40">
                <div className="flex items-center gap-2 text-[13px] font-medium"><Lightbulb size={14} className="text-warn" />{o.title}</div>
                <p className="mt-1.5 text-xs leading-5 text-muted">{o.body}</p>
                <div className="mt-2.5 flex items-center gap-1 text-xs font-medium text-accent">Plan with Intelligence <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" /></div>
              </Link>
            ))}
          </div>
        </Panel>
      )}

      <form action={`${base}/intelligence`} className="relative overflow-hidden rounded-xl border border-accent/40 bg-gradient-to-r from-accent/[0.12] via-accent/[0.05] to-transparent p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          <div className="flex items-center gap-4 md:w-[38%]">
            <Sparkles size={34} strokeWidth={1.25} className="shrink-0 text-accent" />
            <div>
              <div className="text-lg font-semibold">CAST Intelligence</div>
              <p className="text-[13px] leading-5 text-muted">Your creative partner, with complete knowledge of your IP, characters, worlds and production history.</p>
            </div>
          </div>
          <div className="flex flex-1 items-center gap-2 rounded-lg border border-line bg-bg/70 p-1.5 pl-4">
            <input name="q" required placeholder="e.g. “Create a 30-second animated short for a Christmas campaign”" className="h-9 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-faint" />
            <button className="flex h-9 w-10 items-center justify-center rounded-md bg-accent text-white hover:bg-accent/90" aria-label="Ask CAST Intelligence"><ArrowUpRight size={16} /></button>
          </div>
        </div>
      </form>
    </div>
  );
}

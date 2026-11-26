import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { getCtx, tx, can } from '@/lib/server/ctx';
import { Badge, Button, DemoTag, Empty, fmtDate, ModuleBadge, PageHeader, Panel, PanelHeader, Progress, Status, Swatch, Tabs, Thumb, cx } from '@/components/ui';
import { BIBLE_SECTIONS } from '@/lib/services/knowledge';
import { BibleForm, KnowledgeForm, RetrievalTester, RuleForm, WorldForm } from '../forms';
import { addKnowledge, addRule, addWorld, reindex, testRetrieval, toggleRule, updateBible } from '../actions';

export const metadata = { title: 'IP Studio' };

const CREATIVE = ['vision', 'audience', 'tone', 'world', 'lore', 'narrative', 'visual', 'restrictions', 'productions'];

export default async function IpPage({ params, searchParams }: { params: Promise<{ org: string; ip: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { org, ip: slug } = await params;
  const tab = (await searchParams).tab ?? 'overview';
  const ctx = await getCtx(org);
  if (!can(ctx, 'knowledge.view')) notFound();
  const d = await tx(ctx, async (q) => {
    const ip = await q.one(`select * from ips where slug = $1`, [slug]);
    if (!ip) return null;
    const [characters, worlds, rules, projects, docs, idx] = await Promise.all([
      q.query(`select id, name, slug, tagline, cover_url from characters where ip_id = $1 order by created_at`, [ip.id]),
      q.query(`select w.*, (select count(*) from characters c where c.world_id = w.id)::int as residents from worlds w where ip_id = $1 order by created_at`, [ip.id]),
      q.query(`select r.*, c.name as character_name from creative_rules r left join characters c on c.id = r.character_id where r.ip_id = $1 order by r.active desc, r.severity, r.created_at`, [ip.id]),
      q.query(`select id, name, module, status, progress, release_date, cover_url from projects where ip_id = $1 order by progress desc`, [ip.id]),
      q.query(`select d.id, d.title, d.source, d.created_at, length(d.body)::int as chars, (select count(*) from knowledge_chunks c where c.doc_id = d.id)::int as chunks,
                      (select min(embedding_model) from knowledge_chunks c where c.doc_id = d.id) as model from knowledge_docs d where d.ip_id = $1 order by d.created_at desc`, [ip.id]),
      q.one(`select count(*)::int as chunks, count(distinct embedding_model)::int as models, min(embedding_model) as model from knowledge_chunks where ip_id = $1`, [ip.id]),
    ]);
    return { ip, characters, worlds, rules, projects, docs, idx };
  });
  if (!d) notFound();
  const { ip } = d;
  const base = `/o/${org}/ips/${slug}`;
  const edit = can(ctx, 'ip.edit');
  const commercial = can(ctx, 'commercial.view');
  const bible = ip.bible ?? {};

  return (
    <>
      <div className="relative -mx-4 -mt-6 mb-6 h-[220px] overflow-hidden lg:-mx-8 lg:-mt-7">
        {ip.cover_url && <img src={ip.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover object-[center_62%]" />}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-bg/0" />
        <div className="absolute bottom-5 left-4 right-4 flex items-end justify-between gap-4 lg:left-8 lg:right-8">
          <div>
            <div className="mb-1 text-xs text-white/80"><Link href={`/o/${org}/ips`} className="hover:underline">IP Studio</Link> / {ip.name}</div>
            <h1 className="text-[34px] font-bold leading-none tracking-tight text-white drop-shadow">{ip.name}</h1>
            <p className="mt-2 max-w-2xl text-[13.5px] text-white/85">{ip.tagline}</p>
          </div>
          <div className="hidden items-center gap-2 sm:flex">{ip.cover_url?.startsWith('/demo/') && <DemoTag className="bg-black/50" label="Demo artwork" />}<Status s={ip.status} /></div>
        </div>
      </div>

      <Tabs base={base} active={tab} tabs={[
        { id: 'overview', label: 'Overview' }, { id: 'bible', label: 'Brand bible' }, { id: 'rules', label: 'Creative rules', count: d.rules.filter((r) => r.active).length },
        { id: 'worlds', label: 'Worlds', count: d.worlds.length }, { id: 'characters', label: 'Characters', count: d.characters.length },
        { id: 'knowledge', label: 'Knowledge', count: d.docs.length }, ...(commercial ? [{ id: 'commercial', label: 'Commercial & rights' }] : []),
      ]} />

      {tab === 'overview' && (
        <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
          <div className="space-y-5">
            <Panel className="p-5">
              <div className="label">Logline</div>
              <p className="text-[15px] leading-7">{ip.logline}</p>
              <div className="mt-5 grid gap-5 md:grid-cols-2">
                {['vision', 'audience', 'tone', 'narrative'].map((k) => bible[k] && (
                  <div key={k}><div className="label">{BIBLE_SECTIONS[k]}</div><p className="text-[13px] leading-6 text-fg/85">{bible[k]}</p></div>
                ))}
              </div>
            </Panel>
            <Panel>
              <PanelHeader title="Characters" action={<Link className="text-xs text-accent hover:underline" href={`/o/${org}/characters`}>Character Studio →</Link>} />
              <div className="grid grid-cols-3 gap-3 p-4 pt-1 sm:grid-cols-6">
                {d.characters.map((c) => (
                  <Link key={c.id} href={`/o/${org}/characters/${c.id}`} className="group text-center">
                    <Thumb src={c.cover_url} alt={c.name} className="aspect-square transition-transform group-hover:scale-[1.02]" />
                    <div className="mt-1.5 text-xs font-medium">{c.name}</div>
                  </Link>
                ))}
              </div>
            </Panel>
            <Panel>
              <PanelHeader title="Productions" sub="One IP, every format" />
              <div className="divide-y divide-line px-4 pb-2">
                {d.projects.map((p) => (
                  <Link key={p.id} href={`/o/${org}/projects/${p.id}`} className="flex items-center gap-3 py-2.5">
                    <ModuleBadge m={p.module} />
                    <span className="min-w-0 flex-1 truncate text-[13px]">{p.name}</span>
                    <Status s={p.status} />
                    <div className="hidden w-24 sm:block"><Progress value={p.progress} /></div>
                  </Link>
                ))}
              </div>
            </Panel>
          </div>
          <div className="space-y-5">
            <Panel className="p-4">
              <div className="label">Approved palette</div>
              <div className="mt-2 grid grid-cols-2 gap-3">{(ip.palette as any[]).map((c) => <Swatch key={c.hex} hex={c.hex} name={c.name} />)}</div>
            </Panel>
            <Panel className="p-4">
              <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><ShieldCheck size={15} className="text-ok" />Inherited by every generation</div>
              <ul className="space-y-1.5">
                {d.rules.filter((r) => r.active && r.severity === 'hard').slice(0, 6).map((r) => (
                  <li key={r.id} className="flex gap-2 text-xs leading-5 text-muted"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent" />{r.character_name && <b className="font-medium text-fg">{r.character_name}:</b>} {r.rule}</li>
                ))}
              </ul>
              <Link href={`${base}?tab=rules`} className="mt-3 block text-xs text-accent hover:underline">All creative rules →</Link>
            </Panel>
            <Panel className="p-4">
              <div className="label">Knowledge index</div>
              <div className="mt-1 flex items-baseline gap-2"><span className="text-2xl font-semibold tabular-nums">{d.idx?.chunks ?? 0}</span><span className="text-xs text-muted">chunks from {d.docs.length} documents</span></div>
              <p className="mt-1 font-mono text-2xs text-faint">{d.idx?.model ?? 'not indexed'}{d.idx?.models > 1 ? ` + ${d.idx.models - 1} more` : ''}</p>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'bible' && (
        <div className="max-w-4xl">
          <BibleForm action={updateBible.bind(null, org, ip.id)} sections={Object.fromEntries(CREATIVE.map((k) => [k, BIBLE_SECTIONS[k]]))} values={bible} tagline={ip.tagline ?? ''} logline={ip.logline ?? ''} canEdit={edit} />
        </div>
      )}

      {tab === 'rules' && (
        <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
          <Panel>
            <PanelHeader title="Creative rules" sub="Applied automatically to every generation in the modules they target. Hard rules are non-negotiable." />
            <div className="divide-y divide-line">
              {d.rules.map((r) => (
                <div key={r.id} className={cx('flex items-start gap-3 px-4 py-3', !r.active && 'opacity-50')}>
                  <Badge tone={r.severity === 'hard' ? 'bad' : 'neutral'}>{r.severity}</Badge>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px]">{r.character_name && <span className="mr-1 font-semibold">{r.character_name}:</span>}{r.rule}</div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-2xs text-faint">
                      <span className="capitalize">{r.kind}</span>
                      <span>{r.applies_to.length ? r.applies_to.join(', ') : 'all modules'}</span>
                      {r.prompt_hint && <span>+ “{r.prompt_hint}”</span>}
                      {r.negative_hint && <span>− “{r.negative_hint}”</span>}
                    </div>
                  </div>
                  {edit && <form action={toggleRule.bind(null, org, r.id)}><Button size="sm" variant="ghost">{r.active ? 'Disable' : 'Enable'}</Button></form>}
                </div>
              ))}
            </div>
          </Panel>
          {edit ? <Panel className="h-fit p-4"><div className="mb-3 text-[14px] font-semibold">Add a rule</div><RuleForm action={addRule.bind(null, org, ip.id)} characters={d.characters} /></Panel> : null}
        </div>
      )}

      {tab === 'worlds' && (
        <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
          <div className="grid gap-4 md:grid-cols-2">
            {d.worlds.map((w) => (
              <Panel key={w.id} className="overflow-hidden">
                <Thumb src={w.cover_url} alt={w.name} className="aspect-[16/9] rounded-none" demo={w.cover_url?.startsWith('/demo/')} />
                <div className="p-4"><div className="flex items-center justify-between"><div className="font-semibold">{w.name}</div><span className="text-2xs text-faint">{w.residents} residents</span></div><p className="mt-1 text-xs leading-5 text-muted">{w.description}</p></div>
              </Panel>
            ))}
          </div>
          {edit && <Panel className="h-fit p-4"><div className="mb-3 text-[14px] font-semibold">Add a world</div><WorldForm action={addWorld.bind(null, org, ip.id)} /></Panel>}
        </div>
      )}

      {tab === 'characters' && (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          {d.characters.map((c) => (
            <Link key={c.id} href={`/o/${org}/characters/${c.id}`} className="group">
              <Panel className="overflow-hidden p-2 transition-colors group-hover:border-faint/40">
                <Thumb src={c.cover_url} alt={c.name} className="aspect-square" demo />
                <div className="px-1 pb-1 pt-2"><div className="text-[13px] font-semibold">{c.name}</div><div className="line-clamp-2 text-2xs text-muted">{c.tagline}</div></div>
              </Panel>
            </Link>
          ))}
        </div>
      )}

      {tab === 'knowledge' && (
        <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
          <div className="space-y-5">
            <Panel className="p-4">
              <div className="mb-1 text-[14px] font-semibold">Test retrieval</div>
              <p className="mb-3 text-xs text-muted">This is exactly what CAST Intelligence and the production tools retrieve before generating.</p>
              <RetrievalTester action={testRetrieval.bind(null, org, ip.id)} />
            </Panel>
            <Panel>
              <PanelHeader title="Indexed documents" sub={`${d.idx?.chunks ?? 0} chunks · embedding model ${d.idx?.model ?? '—'}`} action={edit && <form action={async () => { 'use server'; await reindex(org, ip.id); }}><Button size="sm" variant="secondary"><RefreshCw size={13} />Re-index</Button></form>} />
              <div className="divide-y divide-line">
                {d.docs.map((doc) => (
                  <div key={doc.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                    <Badge>{doc.source}</Badge>
                    <span className="min-w-0 flex-1 truncate">{doc.title}</span>
                    <span className="hidden text-2xs text-faint sm:inline">{doc.chunks} chunks · {(doc.chars / 1000).toFixed(1)}k chars</span>
                    <span className="text-2xs text-faint">{fmtDate(doc.created_at)}</span>
                  </div>
                ))}
                {!d.docs.length && <Empty title="Nothing indexed yet">Write the brand bible or add reference material.</Empty>}
              </div>
            </Panel>
          </div>
          {edit && <Panel className="h-fit p-4"><div className="mb-1 text-[14px] font-semibold">Add reference material</div><p className="mb-3 text-xs text-muted">Indexed into this IP only. Other organisations can never retrieve it.</p><KnowledgeForm action={addKnowledge.bind(null, org, ip.id)} /></Panel>}
        </div>
      )}

      {tab === 'commercial' && commercial && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel className="p-5"><div className="label">Commercial strategy</div><p className="text-[13.5px] leading-6">{bible.commercial ?? '—'}</p></Panel>
            <Panel className="p-5"><div className="label flex items-center gap-1.5"><Lock size={11} />Rights and ownership</div><p className="text-[13.5px] leading-6">{bible.rights ?? '—'}</p><p className="mt-3 text-2xs text-faint">Rights records here are demonstration data. Connect your legal registry before relying on them.</p></Panel>
          </div>
          {edit && <Panel className="p-5"><BibleForm action={updateBible.bind(null, org, ip.id)} sections={{ commercial: BIBLE_SECTIONS.commercial, rights: BIBLE_SECTIONS.rights }} values={bible} tagline={ip.tagline ?? ''} logline={ip.logline ?? ''} canEdit={edit} /></Panel>}
        </div>
      )}
    </>
  );
}

import Link from 'next/link';
import { getCtx, tx, staffOnly } from '@/lib/server/ctx';
import { Badge, PageHeader, Panel, Thumb } from '@/components/ui';

export const metadata = { title: 'Character Studio' };

export default async function CharactersPage({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ generate?: string }> }) {
  const { org } = await params;
  const wantsGenerate = (await searchParams).generate === '1';
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const rows = await tx(ctx, (q) =>
    q.query(`select c.*, i.name as ip_name, i.slug as ip_slug, w.name as world_name,
                    (select count(*) from asset_characters ac join assets a on a.id = ac.asset_id where ac.character_id = c.id and a.status = 'approved')::int as approved,
                    (select count(*) from creative_rules r where r.character_id = c.id and r.active)::int as own_rules
               from characters c join ips i on i.id = c.ip_id left join worlds w on w.id = c.world_id order by i.created_at, c.created_at`),
  );
  const byIp = new Map<string, typeof rows>();
  for (const r of rows) byIp.set(r.ip_name, [...(byIp.get(r.ip_name) ?? []), r]);
  return (
    <>
      <PageHeader title="Character Studio" sub="Canonical profiles, approved references and fidelity rules for every character. Generation tools and consistency reviews live on each profile." />
      {wantsGenerate && <div className="mb-5 rounded-lg border border-accent/30 bg-accent/[0.06] px-4 py-3 text-[13px]">Choose a character to open its generation tools. Every output inherits that character’s canonical description and rules.</div>}
      {[...byIp].map(([ip, chars]) => (
        <section key={ip} className="mb-8">
          <div className="mb-3 flex items-center gap-2"><h2 className="text-[15px] font-semibold">{ip}</h2><span className="text-xs text-faint">{chars.length} characters</span></div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {chars.map((c) => (
              <Link key={c.id} href={`/o/${org}/characters/${c.id}${wantsGenerate ? '?tab=generate' : ''}`} className="group">
                <Panel className="flex gap-4 p-3 transition-colors group-hover:border-faint/40">
                  <Thumb src={c.cover_url} alt={c.name} className="h-28 w-28 shrink-0" demo={c.cover_url?.startsWith('/demo/')} />
                  <div className="min-w-0 flex-1 py-0.5">
                    <div className="flex items-center justify-between gap-2"><span className="text-[15px] font-semibold">{c.name}</span>{c.world_name && <span className="truncate text-2xs text-faint">{c.world_name}</span>}</div>
                    <p className="mt-0.5 line-clamp-2 text-xs leading-5 text-muted">{c.tagline}</p>
                    <div className="mt-2 flex gap-2">{(c.palette as any[]).slice(0, 3).map((p) => <span key={p.hex} className="h-4 w-4 rounded-sm border border-line" style={{ background: p.hex }} title={`${p.name} ${p.hex}`} />)}</div>
                    <div className="mt-2 flex flex-wrap gap-1.5"><Badge tone="ok">{c.approved} approved</Badge>{c.own_rules > 0 && <Badge tone="accent">{c.own_rules} own rule{c.own_rules > 1 ? 's' : ''}</Badge>}</div>
                  </div>
                </Panel>
              </Link>
            ))}
          </div>
        </section>
      ))}
      {!rows.length && <Panel className="p-8 text-center text-sm text-muted">No characters yet. Create an IP first, then add characters.</Panel>}
    </>
  );
}

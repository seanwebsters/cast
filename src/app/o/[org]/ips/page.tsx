import Link from 'next/link';
import { getCtx, tx, can, staffOnly } from '@/lib/server/ctx';
import { DemoTag, PageHeader, Panel, Status } from '@/components/ui';
import { NewIpDialog } from './forms';
import { createIp } from './actions';

export const metadata = { title: 'IP Studio' };

export default async function IpsPage({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ new?: string }> }) {
  const { org } = await params;
  const openNew = (await searchParams).new === '1';
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const ips = await tx(ctx, (q) =>
    q.query(`select i.*, (select count(*) from characters c where c.ip_id = i.id)::int as characters, (select count(*) from projects p where p.ip_id = i.id)::int as projects,
                    (select count(*) from knowledge_docs k where k.ip_id = i.id)::int as docs, (select count(*) from creative_rules r where r.ip_id = i.id and r.active)::int as rules
               from ips i order by i.created_at`),
  );
  return (
    <>
      <PageHeader title="IP Studio" sub="Every intellectual property has a persistent creative intelligence layer: its bible, rules, worlds, characters and indexed reference material. Every generation inherits it." actions={can(ctx, 'ip.edit') && <NewIpDialog action={createIp.bind(null, org)} defaultOpen={openNew} />} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {ips.map((ip) => (
          <Link key={ip.id} href={`/o/${org}/ips/${ip.slug}`} className="group">
            <Panel className="overflow-hidden transition-colors group-hover:border-faint/40">
              <div className="relative aspect-[16/8] bg-raised">
                {ip.cover_url ? <img src={ip.cover_url} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-4xl font-black text-faint/40">{ip.name[0]}</div>}
                <div className="scrim absolute inset-0" />
                <div className="absolute bottom-3 left-4 text-xl font-bold text-white">{ip.name}</div>
                {ip.cover_url?.startsWith('/demo/') && <DemoTag className="absolute right-2 top-2 bg-black/50" />}
              </div>
              <div className="p-4">
                <div className="flex items-center justify-between gap-2"><p className="truncate text-[13px] text-muted">{ip.tagline ?? 'No tagline yet'}</p><Status s={ip.status} /></div>
                <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                  {[['Characters', ip.characters], ['Projects', ip.projects], ['Rules', ip.rules], ['Docs', ip.docs]].map(([l, n]) => (
                    <div key={l as string} className="rounded-md border border-line py-1.5"><div className="text-sm font-semibold tabular-nums">{n}</div><div className="text-2xs text-faint">{l}</div></div>
                  ))}
                </div>
              </div>
            </Panel>
          </Link>
        ))}
      </div>
    </>
  );
}

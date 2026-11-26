import Link from 'next/link';
import { getCtx, tx, staffOnly } from '@/lib/server/ctx';
import { STUDIO } from '@/lib/studio';
import { PageHeader, Panel } from '@/components/ui';

export const metadata = { title: 'Production Studio' };

export default async function ProductionPage({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const counts = await tx(ctx, (q) => q.query<{ module: string; n: number }>(`select module, count(*)::int as n from projects group by module`));
  const n = (m: string) => counts.find((c) => c.module === m)?.n ?? 0;
  return (
    <>
      <PageHeader title="Production Studio" sub="Five production disciplines on one shared IP intelligence layer. A rule added in the IP Studio reaches every module immediately." />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {STUDIO.map((m) => {
          const live = m.tools.filter((t) => t.kind !== 'planned').length;
          return (
            <Link key={m.id} href={`/o/${org}/production/${m.id}`} className="group">
              <Panel className="overflow-hidden transition-colors group-hover:border-faint/40">
                <div className="relative aspect-[16/7]"><img src={m.cover} alt="" className="h-full w-full object-cover" /><div className="scrim absolute inset-0" /><div className="absolute bottom-3 left-4 text-lg font-semibold text-white">{m.label}</div></div>
                <div className="p-4">
                  <p className="text-xs text-muted">{m.tagline}</p>
                  <div className="mt-3 flex flex-wrap gap-1">{m.tools.map((t) => <span key={t.id} className={`rounded px-1.5 py-0.5 text-2xs ${t.kind === 'planned' ? 'bg-fg/[0.03] text-faint line-through decoration-faint/40' : 'bg-fg/[0.06] text-muted'}`}>{t.label}</span>)}</div>
                  <div className="mt-3 text-2xs text-faint">{n(m.id)} projects · {live}/{m.tools.length} tools available · strikethrough = planned</div>
                </div>
              </Panel>
            </Link>
          );
        })}
      </div>
    </>
  );
}

import Link from 'next/link';
import { AudioLines, Box, FileText, Film, File as FileIcon, ScrollText } from 'lucide-react';
import { getCtx, tx, can, scopeClause } from '@/lib/server/ctx';
import { isUuid } from '@/lib/db';
import { localEmbed } from '@/lib/ai/local-embed';
import { Badge, Empty, fmtDate, PageHeader, Panel, Status, Thumb } from '@/components/ui';
import { assetSrc } from '@/lib/services/assets';
import { AssetFilters, UploadDialog } from './ui';
import { uploadAssets } from './actions';

export const metadata = { title: 'Asset Library' };
const ICON: Record<string, any> = { video: Film, audio: AudioLines, text: ScrollText, document: FileText, model3d: Box, file: FileIcon };

export default async function AssetsPage({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { org } = await params;
  const sp = await searchParams;
  const ctx = await getCtx(org);
  const data = await tx(ctx, async (q) => {
    const p: unknown[] = [];
    const where: string[] = [scopeClause(ctx, 'a.project_id', p)];
    const add = (sql: string, v: unknown) => { p.push(v); where.push(sql.replace('?', `$${p.length}`)); };
    if (sp.kind) add('a.kind = ?', sp.kind);
    if (sp.status) add('a.status = ?', sp.status); else where.push(`a.status <> 'archived'`);
    if (isUuid(sp.project)) add('a.project_id = ?', sp.project);
    if (isUuid(sp.character)) add('exists (select 1 from asset_characters ac where ac.asset_id = a.id and ac.character_id = ?)', sp.character);
    if (isUuid(sp.collection)) add('exists (select 1 from collection_assets ca where ca.asset_id = a.id and ca.collection_id = ?)', sp.collection);
    if (sp.tag) add('? = any(a.tags)', sp.tag);
    let order = 'a.created_at desc';
    let score = 'null::float8';
    if (sp.q && sp.mode === 'semantic') {
      p.push(`[${localEmbed(sp.q).map((x) => x.toFixed(6)).join(',')}]`);
      score = `(1 - (a.embedding <=> $${p.length}::vector))::float8`;
      order = `a.embedding <=> $${p.length}::vector`;
    } else if (sp.q) add(`(a.title ilike ? or a.description ilike $${p.length + 1} or array_to_string(a.tags, ' ') ilike $${p.length + 1})`, `%${sp.q}%`);
    const assets = await q.query(
      `select a.id, a.title, a.kind, a.status, a.public_url, a.storage_key, a.is_demo, a.created_at, a.tags, a.version, ${score} as score, p.name as project_name,
              (select count(*) from assets d where d.content_hash = a.content_hash and d.id <> a.id and a.content_hash is not null)::int as dups
         from assets a left join projects p on p.id = a.project_id where ${where.join(' and ')} order by ${order} limit 120`,
      p,
    );
    const projects = await q.query(`select id, name from projects where ${ctx.role === 'collaborator' ? `id = any($1::uuid[])` : 'true'} order by name`, ctx.role === 'collaborator' ? [ctx.scope.projectIds ?? []] : []);
    const characters = ctx.role === 'collaborator' ? [] : await q.query(`select id, name from characters order by name`);
    const collections = await q.query(`select c.id, c.name, (select count(*) from collection_assets ca where ca.collection_id = c.id)::int as n from collections c order by c.created_at desc`);
    const counts = await q.one(`select count(*)::int as total, count(*) filter (where status = 'in_review')::int as review, count(*) filter (where is_demo)::int as demo from assets`);
    return { assets, projects, characters, collections, counts };
  });
  return (
    <>
      <PageHeader
        title="Asset Library"
        sub={`${data.counts.total} assets · ${data.counts.review} in review. Every asset is traceable to its source, model, prompt, references and approvals.`}
        actions={can(ctx, 'asset.upload') && <UploadDialog action={uploadAssets.bind(null, org)} projects={data.projects} characters={data.characters} defaultOpen={sp.upload === '1'} />}
      />
      {data.counts.demo > 0 && <p className="mb-4 rounded-md border border-warn/25 bg-warn/[0.06] px-3 py-2 text-xs text-warn">{data.counts.demo} assets are AI-generated demonstration placeholders, labelled “Demo”. Upload authentic brand materials to replace them.</p>}
      <AssetFilters projects={data.projects} characters={data.characters} collections={data.collections} />
      {sp.q && sp.mode === 'semantic' && <p className="mb-3 text-2xs text-faint">Semantic results ranked by similarity (local lexical embeddings, cast-local-hash-512).</p>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
        {data.assets.map((a) => {
          const Icon = ICON[a.kind];
          return (
            <Link key={a.id} href={`/o/${org}/assets/${a.id}`} className="group">
              <Panel className="overflow-hidden transition-colors group-hover:border-faint/40">
                {a.kind === 'image' ? (
                  <Thumb src={assetSrc(a)} alt={a.title} className="aspect-[4/3] rounded-none" demo={a.is_demo} />
                ) : (
                  <div className="relative flex aspect-[4/3] flex-col items-center justify-center gap-2 bg-raised text-faint"><Icon size={26} strokeWidth={1.25} /><span className="text-2xs uppercase tracking-wider">{a.kind}</span>{a.is_demo && <span className="absolute left-1.5 top-1.5 rounded bg-black/55 px-1 text-[9px] font-semibold uppercase text-warn">Demo</span>}</div>
                )}
                <div className="p-2.5">
                  <div className="truncate text-[12.5px] font-medium">{a.title}</div>
                  <div className="mt-1 flex items-center justify-between gap-1">
                    <Status s={a.status} />
                    <span className="flex items-center gap-1 text-2xs text-faint">{a.score != null && <span className="font-mono">{a.score.toFixed(2)}</span>}{a.version > 1 && <span>v{a.version}</span>}{a.dups > 0 && <Badge tone="warn">dup</Badge>}{fmtDate(a.created_at)}</span>
                  </div>
                </div>
              </Panel>
            </Link>
          );
        })}
      </div>
      {!data.assets.length && <Panel><Empty title="No assets match">Try clearing filters, or switch between keyword and semantic search.</Empty></Panel>}
      {data.collections.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 text-[13px] font-semibold">Collections</h2>
          <div className="flex flex-wrap gap-2">{data.collections.map((c) => <Link key={c.id} href={`/o/${org}/assets?collection=${c.id}`} className="rounded-md border border-line px-3 py-1.5 text-xs hover:border-faint">{c.name} <span className="text-faint">{c.n}</span></Link>)}</div>
        </section>
      )}
    </>
  );
}

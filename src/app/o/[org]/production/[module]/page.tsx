import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCtx, tx, can, staffOnly } from '@/lib/server/ctx';
import { modelOptions } from '@/lib/ai/gateway';
import { STUDIO, studioModule } from '@/lib/studio';
import { Panel, PanelHeader, Progress, Status, Thumb } from '@/components/ui';
import { ModelSelect } from '@/components/ModelSelect';
import { assetSrc } from '@/lib/services/assets';
import { StudioTools } from '../StudioTools';
import { studioGenerate } from '../actions';

export async function generateMetadata({ params }: { params: Promise<{ module: string }> }) {
  return { title: studioModule((await params).module)?.label ?? 'Production Studio' };
}

export default async function ModulePage({ params }: { params: Promise<{ org: string; module: string }> }) {
  const { org, module } = await params;
  const mod = studioModule(module);
  if (!mod) notFound();
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const d = await tx(ctx, async (q) => ({
    projects: await q.query(`select id, name, status, progress, cover_url, format from projects where module = $1 order by progress desc`, [mod.id]),
    allProjects: await q.query(`select id, name from projects where module = $1 order by name`, [mod.id]),
    ips: await q.query(`select id, name from ips order by created_at`),
    characters: await q.query(`select id, name from characters order by created_at`),
    assets: await q.query(`select a.id, a.title, a.kind, a.public_url, a.storage_key, a.is_demo from assets a left join projects p on p.id = a.project_id where (p.module = $1 or $1 = any(a.tags)) and a.kind = 'image' order by a.created_at desc limit 8`, [mod.id]),
  }));
  const g = { allowedProviders: ctx.org.settings.allowedProviders };
  const base = `/o/${org}`;
  return (
    <>
      <div className="relative -mx-4 -mt-6 mb-6 h-[170px] overflow-hidden lg:-mx-8 lg:-mt-7">
        <img src={mod.cover} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/60 to-transparent" />
        <div className="absolute bottom-5 left-4 lg:left-8">
          <div className="mb-1 text-xs text-muted"><Link href={`${base}/production`} className="hover:underline">Production Studio</Link></div>
          <h1 className="text-[28px] font-semibold tracking-tight">{mod.label}</h1>
          <p className="text-[13.5px] text-muted">{mod.tagline}</p>
        </div>
        <div className="absolute bottom-5 right-4 hidden gap-1 lg:right-8 lg:flex">{STUDIO.map((m) => <Link key={m.id} href={`${base}/production/${m.id}`} className={`rounded-md px-2.5 py-1 text-xs ${m.id === mod.id ? 'bg-fg/15 text-fg' : 'text-muted hover:text-fg'}`}>{m.label}</Link>)}</div>
      </div>
      <StudioTools
        org={org}
        tools={mod.tools.map((t) => ({ id: t.id, label: t.label, kind: t.kind, description: t.description, needs: t.needs, href: t.href?.(base) }))}
        action={studioGenerate.bind(null, org, mod.id)}
        ips={d.ips} characters={d.characters} projects={d.allProjects}
        models={{ text: <ModelSelect options={modelOptions('text', g)} />, image: <ModelSelect options={modelOptions('image', g)} />, voice: <ModelSelect options={modelOptions('audio.tts', g)} /> }}
        canGenerate={can(ctx, 'generate')}
      />
      <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <Panel>
          <PanelHeader title={`${mod.label} projects`} />
          <div className="divide-y divide-line px-4 pb-2">
            {d.projects.map((p) => <Link key={p.id} href={`${base}/projects/${p.id}`} className="flex items-center gap-3 py-2.5"><Thumb src={p.cover_url} alt="" className="h-9 w-14 shrink-0" /><div className="min-w-0 flex-1"><div className="truncate text-[13px]">{p.name}</div><div className="text-2xs text-faint">{p.format}</div></div><Status s={p.status} /><div className="hidden w-20 sm:block"><Progress value={p.progress} /></div></Link>)}
            {!d.projects.length && <p className="py-4 text-xs text-muted">No projects in this module yet.</p>}
          </div>
        </Panel>
        <Panel>
          <PanelHeader title="Recent visuals" />
          <div className="grid grid-cols-4 gap-2 p-4 pt-1">{d.assets.map((a) => <Link key={a.id} href={`${base}/assets/${a.id}`}><Thumb src={assetSrc(a)} alt={a.title} className="aspect-square" demo={a.is_demo} /></Link>)}{!d.assets.length && <p className="col-span-4 text-xs text-muted">Nothing yet.</p>}</div>
        </Panel>
      </div>
    </>
  );
}

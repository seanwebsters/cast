import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Download, GitBranch, ShieldCheck } from 'lucide-react';
import { getCtx, tx, can } from '@/lib/server/ctx';
import { isUuid } from '@/lib/db';
import { Avatar, Badge, DemoTag, Field, fmtDate, LiveTag, Panel, PanelHeader, Status, timeAgo, btnClass } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui-client';
import { assetSrc } from '@/lib/services/assets';
import { StatusButtons } from '../ui';
import { addToCollection, changeStatus, requestReview, updateAsset, uploadVersion } from '../actions';

export const metadata = { title: 'Asset' };

export default async function AssetPage({ params }: { params: Promise<{ org: string; id: string }> }) {
  const { org, id } = await params;
  if (!isUuid(id)) notFound();
  const ctx = await getCtx(org);
  const d = await tx(ctx, async (q) => {
    const a = await q.one(`select a.*, p.name as project_name, u.name as creator, u.avatar_hue, i.name as ip_name from assets a left join projects p on p.id = a.project_id left join users u on u.id = a.created_by left join ips i on i.id = a.ip_id where a.id = $1`, [id]);
    if (!a) return null;
    if (ctx.role === 'collaborator' && !(ctx.scope.projectIds ?? []).includes(a.project_id)) return null;
    const [chars, approvals, reviews, versions, dups, collections, allColl, projects, allChars, gen] = await Promise.all([
      q.query(`select c.id, c.name, c.cover_url, ac.role from asset_characters ac join characters c on c.id = ac.character_id where ac.asset_id = $1`, [id]),
      q.query(`select ap.*, r.name as requester, dcd.name as decider from approvals ap left join users r on r.id = ap.requested_by left join users dcd on dcd.id = ap.decided_by where ap.subject_id = $1 or (ap.meta->'assetIds') ? $1::text order by ap.created_at desc`, [id]),
      q.query(`select cr.*, c.name as character_name from consistency_reviews cr join characters c on c.id = cr.character_id where cr.asset_id = $1 order by cr.created_at desc`, [id]),
      q.query(`with recursive up as (select id, parent_id, version, title, created_at from assets where id = $1 union all select a.id, a.parent_id, a.version, a.title, a.created_at from assets a join up on a.id = up.parent_id)
               select * from up union select id, parent_id, version, title, created_at from assets where parent_id = $1 order by version`, [id]),
      a.content_hash ? q.query(`select id, title from assets where content_hash = $1 and id <> $2`, [a.content_hash, id]) : Promise.resolve([]),
      q.query(`select c.id, c.name from collection_assets ca join collections c on c.id = ca.collection_id where ca.asset_id = $1`, [id]),
      q.query(`select id, name from collections order by name`),
      q.query(`select id, name from projects order by name`),
      q.query(`select id, name from characters order by name`),
      a.provenance?.generationId ? q.one(`select provider, model, cost_cents, latency_ms, live, created_at from generations where id = $1`, [a.provenance.generationId]) : Promise.resolve(null),
    ]);
    return { a, chars, approvals, reviews, versions, dups, collections, allColl, projects, allChars, gen };
  });
  if (!d) notFound();
  const { a } = d;
  const src = assetSrc(a);
  const pv = a.provenance ?? {};
  const edit = can(ctx, 'asset.edit');
  const rights = a.rights ?? {};

  return (
    <>
      <div className="mb-5 text-xs text-muted"><Link href={`/o/${org}/assets`} className="hover:underline">Asset Library</Link> / {a.title}</div>
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <Panel className="overflow-hidden">
            <div className="flex items-center justify-center bg-black/40">
              {a.kind === 'image' && src && <img src={src} alt={a.title} className="max-h-[70vh] w-auto" />}
              {a.kind === 'video' && src && <video src={src} controls className="max-h-[70vh] w-full" />}
              {a.kind === 'audio' && src && <div className="w-full p-8"><audio src={src} controls className="w-full" /></div>}
              {(a.kind === 'text' || a.kind === 'document') && a.text_content && <pre className="max-h-[70vh] w-full overflow-auto whitespace-pre-wrap bg-panel p-6 font-sans text-[13.5px] leading-6">{a.text_content}</pre>}
              {!src && !a.text_content && <div className="p-16 text-sm text-muted">No preview available for this file type.</div>}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line p-4">
              <div className="min-w-0">
                <h1 className="truncate text-lg font-semibold">{a.title}</h1>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted"><Status s={a.status} /><span className="capitalize">{a.kind}</span><span>v{a.version}</span>{a.size_bytes && <span>{(Number(a.size_bytes) / 1e6).toFixed(1)} MB</span>}{a.is_demo && <DemoTag label="Demonstration placeholder" />}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusButtons status={a.status} canApprove={can(ctx, 'asset.approve')} actions={{ review: requestReview.bind(null, org, id), approve: changeStatus.bind(null, org, id, 'approved'), reject: changeStatus.bind(null, org, id, 'rejected'), archive: changeStatus.bind(null, org, id, 'archived') }} />
                {a.storage_key && <a href={`/api/files/${id}?download=1`} className={btnClass('secondary', 'sm')}><Download size={13} />Download</a>}
                {!a.storage_key && a.public_url && <a href={a.public_url} download className={btnClass('secondary', 'sm')}><Download size={13} />Download</a>}
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Generation provenance" sub="Where this asset came from, and the context it inherited" />
            <div className="grid gap-x-6 gap-y-3 px-4 pb-4 text-[13px] sm:grid-cols-2">
              <div><div className="label">Source</div><div className="capitalize">{pv.source ?? 'unknown'}{pv.uploadedBy && ` · ${pv.uploadedBy}`}</div></div>
              <div><div className="label">Provider / model</div><div className="flex items-center gap-2">{pv.provider ? `${pv.provider} · ${pv.model}` : '—'}{pv.provider && pv.source !== 'upload' && <LiveTag live={pv.live} />}</div></div>
              {d.gen && <div><div className="label">Ledger</div><div className="text-muted">${(Number(d.gen.cost_cents) / 100).toFixed(3)} · {(d.gen.latency_ms / 1000).toFixed(1)}s · {fmtDate(d.gen.created_at, { dateStyle: 'medium', timeStyle: 'short' })}</div></div>}
              {pv.runId && <div><div className="label">Workflow run</div><Link className="text-accent hover:underline" href={`/o/${org}/workflows/runs/${pv.runId}`}>Open run →</Link></div>}
              {pv.brief && <div className="sm:col-span-2"><div className="label">Brief</div><p className="text-muted">{pv.brief}</p></div>}
              {pv.prompt && <div className="sm:col-span-2"><div className="label">Full prompt sent</div><pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-md border border-line bg-bg p-2.5 font-mono text-2xs leading-5 text-muted">{pv.prompt}</pre></div>}
              {pv.inheritedRules?.length > 0 && <div className="sm:col-span-2"><div className="label flex items-center gap-1"><ShieldCheck size={11} />Inherited rules ({pv.inheritedRules.length})</div><ul className="space-y-1">{pv.inheritedRules.map((r: any, i: number) => <li key={i} className="text-xs text-muted">· {r.rule}</li>)}</ul></div>}
              {pv.references?.length > 0 && <div className="sm:col-span-2"><div className="label">Reference materials</div><div className="flex flex-wrap gap-1.5">{pv.references.map((r: any, i: number) => <Badge key={i}>{r.type}: {r.title}</Badge>)}</div></div>}
              {pv.note && <p className="text-xs text-warn sm:col-span-2">{pv.note}</p>}
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Approval history" />
            <div className="divide-y divide-line">
              {d.approvals.map((ap) => (
                <div key={ap.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                  <Status s={ap.status} />
                  <span className="min-w-0 flex-1 truncate">{ap.title}</span>
                  <span className="text-2xs text-faint">requested by {ap.requester ?? '—'}{ap.decider && ` · decided by ${ap.decider}`} · {timeAgo(ap.decided_at ?? ap.created_at)}</span>
                </div>
              ))}
              {d.reviews.map((r) => (
                <div key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                  <Status s={r.verdict} /><span className="flex-1">Consistency review · {r.character_name}{r.score != null && ` · ${r.score}/100`}</span>{r.is_demo && <DemoTag label="Seeded" />}<span className="text-2xs text-faint">{timeAgo(r.created_at)}</span>
                </div>
              ))}
              {!d.approvals.length && !d.reviews.length && <p className="px-4 py-4 text-xs text-muted">No approvals or reviews yet.</p>}
            </div>
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel className="space-y-3 p-4 text-[13px]">
            <div className="flex items-center gap-2.5"><Avatar name={a.creator ?? 'System'} hue={a.avatar_hue ?? 220} size={26} /><div className="leading-4"><div>{a.creator ?? 'System'}</div><div className="text-2xs text-faint">{fmtDate(a.created_at, { dateStyle: 'medium', timeStyle: 'short' })}</div></div></div>
            <div><div className="label">IP / project</div>{a.ip_name ?? '—'}{a.project_id && <> · <Link href={`/o/${org}/projects/${a.project_id}`} className="text-accent hover:underline">{a.project_name}</Link></>}</div>
            <div><div className="label">Characters</div><div className="flex flex-wrap gap-1.5">{d.chars.map((c) => <Link key={c.id + c.role} href={`/o/${org}/characters/${c.id}`}><Badge tone="accent">{c.name}{c.role !== 'appears' && ` · ${c.role.replace('_', ' ')}`}</Badge></Link>)}{!d.chars.length && <span className="text-muted">None</span>}</div></div>
            <div><div className="label">Tags</div><div className="flex flex-wrap gap-1.5">{a.tags.map((t: string) => <Link key={t} href={`/o/${org}/assets?tag=${t}`}><Badge>{t}</Badge></Link>)}</div></div>
            <div><div className="label">Usage rights</div><div className="text-muted">{rights.owner ?? '—'} · {rights.licence ?? '—'} · {rights.commercialUse ? <span className="text-ok">Commercial use cleared</span> : <span className="text-warn">Not cleared for commercial use</span>}{rights.expires && ` · expires ${fmtDate(rights.expires)}`}</div>{rights.note && <p className="mt-1 text-2xs text-faint">{rights.note}</p>}</div>
            {d.dups.length > 0 && <div className="rounded-md border border-warn/30 bg-warn/[0.07] p-2.5 text-xs text-warn">Duplicate content detected: {d.dups.map((x: any) => <Link key={x.id} className="underline" href={`/o/${org}/assets/${x.id}`}>{x.title}</Link>)}</div>}
          </Panel>

          <Panel>
            <PanelHeader title="Version history" action={<GitBranch size={14} className="text-faint" />} />
            <div className="divide-y divide-line">{d.versions.map((v) => <Link key={v.id} href={`/o/${org}/assets/${v.id}`} className={`flex items-center justify-between px-4 py-2 text-[13px] ${v.id === id ? 'bg-fg/[0.04]' : ''}`}><span>v{v.version} · {v.title}</span><span className="text-2xs text-faint">{fmtDate(v.created_at)}</span></Link>)}</div>
            {can(ctx, 'asset.upload') && <div className="border-t border-line p-4"><ActionForm action={uploadVersion.bind(null, org, id)} className="flex items-center gap-2"><input type="file" name="file" className="min-w-0 flex-1 text-xs" /><Submit size="sm" variant="secondary">Upload new version</Submit></ActionForm></div>}
          </Panel>

          {edit && (
            <Panel className="p-4">
              <div className="mb-3 text-[13px] font-semibold">Collections</div>
              <div className="mb-2 flex flex-wrap gap-1.5">{d.collections.map((c) => <Badge key={c.id}>{c.name}</Badge>)}</div>
              <ActionForm action={addToCollection.bind(null, org, id)} reset className="flex gap-2">
                <select name="collection_id" className="input"><option value="">Choose…</option>{d.allColl.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                <input name="new_collection" placeholder="or new" className="input w-28" />
                <Submit size="sm" variant="secondary">Add</Submit>
              </ActionForm>
            </Panel>
          )}

          {edit && (
            <Panel className="p-4">
              <div className="mb-3 text-[13px] font-semibold">Edit metadata & rights</div>
              <ActionForm action={updateAsset.bind(null, org, id)} className="space-y-3">
                <Field label="Title"><input name="title" defaultValue={a.title} className="input" /></Field>
                <Field label="Description"><textarea name="description" defaultValue={a.description ?? ''} rows={2} className="input" /></Field>
                <Field label="Tags"><input name="tags" defaultValue={a.tags.join(', ')} className="input" /></Field>
                <Field label="Project"><select name="project_id" defaultValue={a.project_id ?? ''} className="input"><option value="">None</option>{d.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
                <div><span className="label">Characters</span><div className="flex flex-wrap gap-1.5">{d.allChars.map((c) => <label key={c.id} className="flex items-center gap-1 rounded border border-line px-1.5 py-0.5 text-xs has-[:checked]:border-accent/50"><input type="checkbox" name="character_ids" value={c.id} defaultChecked={d.chars.some((x) => x.id === c.id)} />{c.name}</label>)}</div></div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Rights owner"><input name="rights_owner" defaultValue={rights.owner ?? ''} className="input" /></Field>
                  <Field label="Licence"><input name="rights_licence" defaultValue={rights.licence ?? ''} className="input" /></Field>
                  <Field label="Territories"><input name="rights_territories" defaultValue={(rights.territories ?? []).join(', ')} className="input" /></Field>
                  <Field label="Expires"><input type="date" name="rights_expires" defaultValue={rights.expires ?? ''} className="input" /></Field>
                </div>
                <Field label="Rights note"><input name="rights_note" defaultValue={rights.note ?? ''} className="input" /></Field>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="rights_commercial" defaultChecked={!!rights.commercialUse} />Cleared for commercial use</label>
                <div className="flex justify-end"><Submit size="sm">Save</Submit></div>
              </ActionForm>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

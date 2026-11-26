import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Box, Clock } from 'lucide-react';
import { getCtx, tx, can, staffOnly } from '@/lib/server/ctx';
import { isUuid } from '@/lib/db';
import { buildContext, visualPrompt } from '@/lib/ai/context';
import { hasLive, modelOptions } from '@/lib/ai/gateway';
import { Badge, DemoTag, Empty, Field, fmtDate, Panel, PanelHeader, Status, Swatch, Tabs, Thumb, timeAgo, cx } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui-client';
import { ModelSelect } from '@/components/ModelSelect';
import { assetSrc } from '@/lib/services/assets';
import { GeneratePanel, ReferenceUpload, ReviewButton, VoiceSample } from '../tools-ui';
import { generateForCharacter, runConsistency, updateCharacter, uploadReference, voiceSample } from '../actions';
import { TOOLS } from '../tools';

export const metadata = { title: 'Character Studio' };

export default async function CharacterPage({ params, searchParams }: { params: Promise<{ org: string; id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { org, id } = await params;
  const tab = (await searchParams).tab ?? 'profile';
  if (!isUuid(id)) notFound();
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const d = await tx(ctx, async (q) => {
    const c = await q.one(`select c.*, i.name as ip_name, i.slug as ip_slug, w.name as world_name from characters c join ips i on i.id = c.ip_id left join worlds w on w.id = c.world_id where c.id = $1`, [id]);
    if (!c) return null;
    const assets = await q.query(
      `select a.id, a.title, a.kind, a.status, a.public_url, a.storage_key, a.is_demo, a.created_at, a.provenance, ac.role,
              (select row_to_json(r) from (select verdict, score, findings, is_demo, created_at, model from consistency_reviews cr where cr.asset_id = a.id and cr.character_id = $1 order by created_at desc limit 1) r) as review
         from asset_characters ac join assets a on a.id = ac.asset_id where ac.character_id = $1 order by a.created_at desc`,
      [id],
    );
    const projects = await q.query(`select id, name, module, status from projects where $1 = any(character_ids) order by progress desc`, [id]);
    return { c, assets, projects };
  });
  if (!d) notFound();
  const { c } = d;
  const g = { orgId: ctx.org.id, userId: ctx.user.id, allowedProviders: ctx.org.settings.allowedProviders };
  const context = await buildContext(g, { ipId: c.ip_id, module: 'character', characterIds: [c.id], detectCharacters: false });
  const base = `/o/${org}/characters/${id}`;
  const refs = d.assets.filter((a) => a.role?.startsWith('reference'));
  const slot = (r: string) => refs.find((a) => a.role === r);
  const approved = d.assets.filter((a) => a.status === 'approved' && !a.role?.startsWith('reference'));
  const rejected = d.assets.filter((a) => a.status === 'rejected');
  const reviewable = d.assets.filter((a) => a.kind === 'image' && !a.role?.startsWith('reference'));
  const profile = c.profile ?? {};

  return (
    <>
      <div className="mb-6 flex flex-col gap-5 md:flex-row md:items-end">
        <Thumb src={c.cover_url} alt={c.name} className="h-36 w-36 shrink-0 rounded-xl border border-line" demo={c.cover_url?.startsWith('/demo/')} />
        <div className="min-w-0 flex-1">
          <div className="mb-1 text-xs text-muted"><Link href={`/o/${org}/characters`} className="hover:underline">Character Studio</Link> / <Link href={`/o/${org}/ips/${c.ip_slug}`} className="hover:underline">{c.ip_name}</Link></div>
          <h1 className="text-[30px] font-semibold leading-9 tracking-tight">{c.name}</h1>
          <p className="mt-1 text-[14px] text-muted">{c.tagline}</p>
          <p className="mt-1 text-xs italic text-faint">{c.meaning}</p>
        </div>
        <div className="flex gap-4">{(c.palette as any[]).map((p) => <Swatch key={p.hex} hex={p.hex} name={p.name} />)}</div>
      </div>

      <Tabs base={base} active={tab} tabs={[
        { id: 'profile', label: 'Profile' }, { id: 'references', label: 'References', count: refs.length }, { id: 'generate', label: 'Generate' },
        { id: 'consistency', label: 'Consistency review', count: reviewable.length }, { id: 'assets', label: 'Approved & rejected', count: approved.length + rejected.length },
        ...(can(ctx, 'character.edit') ? [{ id: 'edit', label: 'Edit profile' }] : []),
      ]} />

      {tab === 'profile' && (
        <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
          <div className="space-y-5">
            <Panel className="space-y-5 p-5">
              {[['Biography', c.biography], ['Personality', c.personality], ['Character psychology', c.psychology], ['Canonical appearance', c.visual]].map(([l, v]) => v && (
                <div key={l}><div className="label">{l}</div><p className="text-[13.5px] leading-6 text-fg/90">{v}</p></div>
              ))}
            </Panel>
            <Panel>
              <PanelHeader title="Relationships" />
              <div className="grid gap-2 p-4 pt-1 sm:grid-cols-2">
                {(c.relationships as any[]).map((r) => (
                  <div key={r.name} className="rounded-md border border-line p-3"><div className="flex items-center justify-between"><span className="text-[13px] font-medium">{r.name}</span><Badge>{r.kind}</Badge></div><p className="mt-1 text-xs text-muted">{r.note}</p></div>
                ))}
              </div>
            </Panel>
            <Panel>
              <PanelHeader title="Appears in" />
              <div className="divide-y divide-line px-4 pb-2">{d.projects.map((p) => <Link key={p.id} href={`/o/${org}/projects/${p.id}`} className="flex items-center justify-between py-2 text-[13px]"><span>{p.name}</span><Status s={p.status} /></Link>)}</div>
            </Panel>
          </div>
          <div className="space-y-5">
            <Panel className="p-4">
              <div className="label">Voice profile</div>
              <p className="text-[13px] leading-6">{c.voice?.description}</p>
              {c.voice?.direction && <p className="mt-1 text-xs text-muted">Direction: {c.voice.direction}</p>}
              <div className="mt-3"><VoiceSample action={voiceSample.bind(null, org, id)} available={hasLive('audio.tts', g) && can(ctx, 'generate')} /></div>
            </Panel>
            <Panel className="p-4">
              <div className="label">Expressions</div>
              <div className="flex flex-wrap gap-1.5">{(profile.expressions ?? []).map((e: string) => <Badge key={e}>{e}</Badge>)}</div>
              <div className="label mt-4">Approved poses</div>
              <div className="flex flex-wrap gap-1.5">{(profile.poses ?? []).map((e: string) => <Badge key={e}>{e}</Badge>)}</div>
              <div className="label mt-4">Animation reference</div>
              <p className="text-xs leading-5 text-muted">{profile.animation ?? '—'}</p>
              <div className="label mt-4">3D model</div>
              <p className="flex items-center gap-1.5 text-xs text-muted"><Box size={13} />{d.assets.find((a) => a.role === 'model3d')?.title ?? profile.model3d ?? 'No 3D model uploaded'}</p>
            </Panel>
            <Panel className="p-4">
              <div className="label">Design restrictions</div>
              <ul className="space-y-1.5">{context.rules.map((r) => <li key={r.id} className="flex gap-2 text-xs leading-5"><span className={cx('mt-0.5 shrink-0 rounded px-1 text-[9px] font-semibold uppercase', r.severity === 'hard' ? 'bg-bad/15 text-bad' : 'bg-fg/10 text-muted')}>{r.severity}</span><span className="text-muted">{r.rule}</span></li>)}</ul>
            </Panel>
            <Panel className="p-4">
              <div className="label">Appearance history</div>
              <ol className="space-y-2">{(profile.history ?? []).slice().reverse().map((h: any, i: number) => <li key={i} className="flex gap-2.5 text-xs"><Clock size={12} className="mt-0.5 text-faint" /><span className="w-16 shrink-0 text-faint">{h.date}</span><span className="text-muted">{h.note}</span></li>)}</ol>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'references' && (
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-3">
            {(['reference_front', 'reference_side', 'reference_rear'] as const).map((r) => {
              const a = slot(r);
              return (
                <Panel key={r} className="p-3">
                  <div className="mb-2 flex items-center justify-between text-xs"><span className="font-medium capitalize">{r.split('_')[1]} view</span>{a ? <Status s={a.status} /> : <Badge>Missing</Badge>}</div>
                  {a ? <Link href={`/o/${org}/assets/${a.id}`}><Thumb src={assetSrc(a)} alt={a.title} className="aspect-square" demo={a.is_demo} /></Link> : <div className="flex aspect-square items-center justify-center rounded-md border border-dashed border-line text-xs text-faint">Upload an approved {r.split('_')[1]} view</div>}
                </Panel>
              );
            })}
          </div>
          {can(ctx, 'character.edit') && <Panel className="p-4"><div className="mb-3 text-[13px] font-semibold">Add a reference</div><ReferenceUpload action={uploadReference.bind(null, org, id)} /><p className="mt-2 text-2xs text-faint">References are stored privately and used by the consistency reviewer as ground truth.</p></Panel>}
          {d.assets.filter((a) => ['expression', 'pose'].includes(a.role)).length > 0 && (
            <div className="grid grid-cols-3 gap-3 md:grid-cols-6">{d.assets.filter((a) => ['expression', 'pose'].includes(a.role)).map((a) => <Link key={a.id} href={`/o/${org}/assets/${a.id}`}><Thumb src={assetSrc(a)} alt={a.title} className="aspect-square" /><div className="mt-1 truncate text-2xs text-muted">{a.role}: {a.title}</div></Link>)}</div>
          )}
        </div>
      )}

      {tab === 'generate' && (
        <Panel className="p-5">
          <GeneratePanel
            org={org}
            action={generateForCharacter.bind(null, org, id)}
            tools={Object.entries(TOOLS).map(([k, v]) => ({ id: k, label: v.label, kind: v.kind }))}
            rules={context.rules.map((r) => ({ rule: r.rule, severity: r.severity }))}
            visual={c.visual}
            modelSelect={<ModelSelect options={modelOptions('image', g)} />}
            textModelSelect={<ModelSelect options={modelOptions('text', g)} />}
            disabled={!can(ctx, 'generate')}
          />
          <details className="mt-5 rounded-md border border-line p-3 text-xs">
            <summary className="cursor-pointer text-muted">Show the exact prompt envelope sent to image models</summary>
            <pre className="mt-2 whitespace-pre-wrap font-mono text-2xs leading-5 text-muted">{visualPrompt(context, '[your direction]')}</pre>
          </details>
        </Panel>
      )}

      {tab === 'consistency' && (
        <Panel>
          <PanelHeader title="Character consistency review" sub={`Compares each asset against ${c.name}’s approved references and every rule above, using a vision model.${hasLive('vision', g) ? '' : ' No vision model is connected: reviews will be recorded as unavailable.'}`} />
          <div className="divide-y divide-line">
            {reviewable.map((a) => (
              <div key={a.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start">
                <Link href={`/o/${org}/assets/${a.id}`}><Thumb src={assetSrc(a)} alt={a.title} className="h-20 w-28 shrink-0" demo={a.is_demo} /></Link>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[13px]"><span className="font-medium">{a.title}</span><Status s={a.status} /></div>
                  {a.review ? (
                    <div className="mt-1.5">
                      <div className="flex items-center gap-2 text-xs"><Status s={a.review.verdict} />{a.review.score != null && <span className="font-semibold tabular-nums">{a.review.score}/100</span>}<span className="text-faint">{a.review.model} · {timeAgo(a.review.created_at)}</span>{a.review.is_demo && <DemoTag label="Seeded example" />}</div>
                      <ul className="mt-1.5 grid gap-1 sm:grid-cols-2">{(a.review.findings ?? []).map((f: any, i: number) => <li key={i} className="flex gap-1.5 text-2xs leading-4"><Status s={f.status} /><span className="text-muted"><b className="font-medium text-fg">{f.check}:</b> {f.note}</span></li>)}</ul>
                    </div>
                  ) : <p className="mt-1 text-xs text-faint">Not reviewed yet.</p>}
                </div>
                {can(ctx, 'generate') && <ReviewButton run={runConsistency.bind(null, org, id, a.id)} />}
              </div>
            ))}
            {!reviewable.length && <Empty title="No assets to review">Generate or upload artwork featuring {c.name} first.</Empty>}
          </div>
        </Panel>
      )}

      {tab === 'assets' && (
        <div className="space-y-6">
          {[['Approved', approved], ['Rejected', rejected]].map(([label, list]: any) => (
            <section key={label}>
              <h3 className="mb-2 text-[13px] font-semibold">{label} <span className="text-faint">{list.length}</span></h3>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
                {list.map((a: any) => <Link key={a.id} href={`/o/${org}/assets/${a.id}`}><Thumb src={a.kind === 'image' ? assetSrc(a) : null} alt={a.title} className="aspect-[4/3]" demo={a.is_demo} /><div className="mt-1 truncate text-2xs text-muted">{a.title}</div><div className="text-2xs text-faint">{fmtDate(a.created_at)}</div></Link>)}
                {!list.length && <p className="text-xs text-muted">None.</p>}
              </div>
            </section>
          ))}
        </div>
      )}

      {tab === 'edit' && can(ctx, 'character.edit') && (
        <Panel className="max-w-3xl p-5">
          <ActionForm action={updateCharacter.bind(null, org, id)} className="space-y-4">
            <Field label="Tagline"><input name="tagline" defaultValue={c.tagline ?? ''} className="input" /></Field>
            <Field label="Name meaning"><input name="meaning" defaultValue={c.meaning ?? ''} className="input" /></Field>
            <Field label="Canonical appearance" hint="Injected verbatim into every image and video prompt for this character."><textarea name="visual" defaultValue={c.visual ?? ''} rows={3} className="input" /></Field>
            {(['biography', 'personality', 'psychology'] as const).map((k) => <Field key={k} label={k[0].toUpperCase() + k.slice(1)}><textarea name={k} defaultValue={c[k] ?? ''} rows={3} className="input" /></Field>)}
            <div className="grid gap-3 md:grid-cols-[1fr_1fr_140px]">
              <Field label="Voice description"><input name="voice_description" defaultValue={c.voice?.description ?? ''} className="input" /></Field>
              <Field label="Voice direction (TTS)"><input name="voice_direction" defaultValue={c.voice?.direction ?? ''} className="input" /></Field>
              <Field label="TTS voice"><select name="voice_tts" defaultValue={c.voice?.ttsVoice ?? 'sage'} className="input">{['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'onyx', 'nova', 'sage', 'shimmer', 'verse'].map((v) => <option key={v}>{v}</option>)}</select></Field>
            </div>
            <div className="flex justify-end"><Submit>Save profile</Submit></div>
          </ActionForm>
        </Panel>
      )}
    </>
  );
}

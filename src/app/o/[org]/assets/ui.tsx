'use client';
import { useState, useTransition } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { Loader2, Search, Upload } from 'lucide-react';
import { ActionForm, Dialog, Submit, type ActionResult, type FormAction } from '@/components/ui-client';
import { Button, btnClass, cx, Field } from '@/components/ui';

export function UploadDialog({ action, projects, characters, defaultOpen }: { action: FormAction; projects: { id: string; name: string }[]; characters: { id: string; name: string }[]; defaultOpen?: boolean }) {
  const [names, setNames] = useState<string[]>([]);
  return (
    <Dialog title="Upload assets" defaultOpen={defaultOpen} wide trigger={<button className={btnClass('primary')}><Upload size={14} />Upload</button>}>
      {() => (
        <ActionForm action={action} reset className="space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line px-4 py-8 text-center hover:border-faint">
            <Upload size={20} className="text-faint" />
            <span className="text-[13px]">{names.length ? `${names.length} file(s): ${names.slice(0, 3).join(', ')}${names.length > 3 ? '…' : ''}` : 'Choose images, video, audio, documents, 3D models or production files'}</span>
            <span className="text-2xs text-faint">Stored privately in your organisation’s storage. Up to 200 MB per file.</span>
            <input type="file" name="files" multiple className="hidden" onChange={(e) => setNames(Array.from(e.target.files ?? []).map((f) => f.name))} />
          </label>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Project"><select name="project_id" className="input"><option value="">No project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Tags" hint="Comma separated"><input name="tags" className="input" placeholder="key-art, holiday" /></Field>
          </div>
          {characters.length > 0 && (
            <div><span className="label">Characters featured</span><div className="flex flex-wrap gap-1.5">{characters.map((c) => <label key={c.id} className="flex cursor-pointer items-center gap-1.5 rounded border border-line px-2 py-1 text-xs has-[:checked]:border-accent/50 has-[:checked]:bg-accent/10"><input type="checkbox" name="character_ids" value={c.id} />{c.name}</label>)}</div></div>
          )}
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
            <Field label="Rights owner"><input name="rights_owner" className="input" placeholder="Defaults to your organisation" /></Field>
            <Field label="Licence"><input name="rights_licence" className="input" placeholder="Owned / licensed / work for hire" /></Field>
            <label className="mt-5 flex items-center gap-2 text-xs"><input type="checkbox" name="rights_commercial" />Cleared for commercial use</label>
          </div>
          <div className="flex justify-end"><Submit pendingLabel="Uploading…">Upload</Submit></div>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function AssetFilters({ projects, characters, collections }: { projects: { id: string; name: string }[]; characters: { id: string; name: string }[]; collections: { id: string; name: string }[] }) {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp.toString());
    if (v) n.set(k, v); else n.delete(k);
    router.push(`${path}?${n.toString()}`);
  };
  const sel = (k: string, label: string, opts: [string, string][]) => (
    <select value={sp.get(k) ?? ''} onChange={(e) => set(k, e.target.value)} className="input h-8 w-auto min-w-[120px] py-0" aria-label={label}>
      <option value="">{label}</option>
      {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <form onSubmit={(e) => { e.preventDefault(); set('q', q); }} className="relative min-w-[240px] flex-1">
        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={sp.get('mode') === 'semantic' ? 'Describe what you’re looking for…' : 'Search titles and tags'} className="input h-8 pl-8" />
      </form>
      <div className="flex rounded-md border border-line p-0.5 text-xs">
        {[['', 'Keyword'], ['semantic', 'Semantic']].map(([v, l]) => <button key={v} onClick={() => set('mode', v)} className={cx('rounded px-2 py-1', (sp.get('mode') ?? '') === v ? 'bg-fg/10 text-fg' : 'text-muted')}>{l}</button>)}
      </div>
      {sel('kind', 'All types', [['image', 'Images'], ['video', 'Video'], ['audio', 'Audio'], ['text', 'Scripts & text'], ['document', 'Documents'], ['model3d', '3D models'], ['file', 'Other files']])}
      {sel('status', 'Any status', [['draft', 'Draft'], ['in_review', 'In review'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['archived', 'Archived']])}
      {sel('character', 'Any character', characters.map((c) => [c.id, c.name]))}
      {sel('project', 'Any project', projects.map((p) => [p.id, p.name]))}
      {collections.length > 0 && sel('collection', 'Any collection', collections.map((c) => [c.id, c.name]))}
    </div>
  );
}

export function StatusButtons({ actions, canApprove, status }: { actions: Record<string, () => Promise<ActionResult>>; canApprove: boolean; status: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();
  const run = (k: string) => start(async () => { const r = await actions[k](); if (!r.ok) setErr(r.error ?? 'Failed'); else { setErr(null); router.refresh(); } });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {pending && <Loader2 size={14} className="animate-spin text-muted" />}
      {status !== 'in_review' && status !== 'approved' && <Button size="sm" variant="secondary" onClick={() => run('review')}>Request approval</Button>}
      {canApprove && status !== 'approved' && <Button size="sm" variant="primary" onClick={() => run('approve')}>Approve</Button>}
      {canApprove && status !== 'rejected' && <Button size="sm" variant="danger" onClick={() => run('reject')}>Reject</Button>}
      {status !== 'archived' && <Button size="sm" variant="ghost" onClick={() => run('archive')}>Archive</Button>}
      {err && <span className="text-xs text-bad">{err}</span>}
    </div>
  );
}

'use client';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { ArrowUpRight, Clock, Image as ImageIcon, PenLine, Volume2 } from 'lucide-react';
import { Submit, type FormAction } from '@/components/ui-client';
import { cx, DemoTag, Field, Badge } from '@/components/ui';
import { Markdown } from '@/components/Markdown';

interface Tool { id: string; label: string; kind: string; description: string; needs?: string; href?: string }

export function StudioTools({ org, tools, action, ips, characters, projects, models, canGenerate }: {
  org: string; tools: Tool[]; action: FormAction; ips: { id: string; name: string }[]; characters: { id: string; name: string }[]; projects: { id: string; name: string }[];
  models: Record<string, React.ReactNode>; canGenerate: boolean;
}) {
  const runnable = tools.filter((t) => ['text', 'image', 'voice'].includes(t.kind));
  const [sel, setSel] = useState(runnable[0]?.id);
  const [state, run] = useActionState(action, null);
  const tool = tools.find((t) => t.id === sel);
  const icon = (k: string) => (k === 'image' ? ImageIcon : k === 'voice' ? Volume2 : k === 'text' ? PenLine : k === 'link' ? ArrowUpRight : Clock);
  return (
    <div className="grid gap-5 xl:grid-cols-[300px_1fr]">
      <div className="space-y-1">
        {tools.map((t) => {
          const Icon = icon(t.kind);
          const inner = (
            <>
              <Icon size={14} className={cx('mt-0.5 shrink-0', t.kind === 'planned' ? 'text-faint' : 'text-accent')} />
              <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 text-[13px] font-medium">{t.label}{t.kind === 'planned' && <Badge>Planned</Badge>}</span><span className="block text-2xs leading-4 text-muted">{t.kind === 'planned' ? `Not yet available: ${t.needs}` : t.description}</span></span>
            </>
          );
          if (t.kind === 'link') return <Link key={t.id} href={t.href!} className="flex gap-2.5 rounded-md border border-transparent px-2.5 py-2 hover:border-line">{inner}</Link>;
          if (t.kind === 'planned') return <div key={t.id} className="flex cursor-not-allowed gap-2.5 rounded-md px-2.5 py-2 opacity-60" aria-disabled>{inner}</div>;
          return <button key={t.id} onClick={() => setSel(t.id)} className={cx('flex w-full gap-2.5 rounded-md border px-2.5 py-2 text-left', sel === t.id ? 'border-accent/40 bg-accent/[0.07]' : 'border-transparent hover:border-line')}>{inner}</button>;
        })}
      </div>
      <div className="rounded-lg border border-line bg-panel p-4">
        {tool ? (
          <form action={run} className="space-y-3">
            <input type="hidden" name="tool" value={tool.id} />
            <div><div className="text-[14px] font-semibold">{tool.label}</div><p className="text-xs text-muted">{tool.description} Every output inherits the selected IP’s bible, rules and characters, and lands in the asset library with provenance.</p></div>
            <Field label={tool.kind === 'voice' ? 'Text to speak' : 'Brief'}><textarea name="brief" rows={4} required className="input leading-6" placeholder={tool.kind === 'voice' ? 'Breathe in slowly… and let the evening arrive.' : 'What should this be about?'} /></Field>
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="IP"><select name="ip_id" className="input">{ips.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field>
              <Field label="Project"><select name="project_id" className="input"><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
              <Field label="Model">{models[tool.kind]}</Field>
            </div>
            <div><span className="label">Characters</span><div className="flex flex-wrap gap-1.5">{characters.map((c) => <label key={c.id} className="flex cursor-pointer items-center gap-1.5 rounded border border-line px-2 py-1 text-xs has-[:checked]:border-accent/50 has-[:checked]:bg-accent/10"><input type="checkbox" name="character_ids" value={c.id} />{c.name}</label>)}</div></div>
            <Submit disabled={!canGenerate} pendingLabel="Generating…">Generate</Submit>
            {!canGenerate && <p className="text-xs text-muted">Your role can’t use generation tools.</p>}
            {state && !state.ok && <p className="rounded-md border border-bad/30 bg-bad/10 px-2.5 py-1.5 text-xs text-bad">{state.error}</p>}
            {state?.ok && (
              <div className="rounded-lg border border-line bg-bg p-3">
                <div className="mb-2 flex items-center gap-2 text-2xs">{state.data.live ? <Badge tone="ok">Live · {state.data.model}</Badge> : <DemoTag label="Demonstration output" />}<Link href={`/o/${org}/assets/${state.data.assetId}`} className="text-accent hover:underline">Open asset & provenance →</Link></div>
                {state.data.text && <div className="max-h-[420px] overflow-auto"><Markdown text={state.data.text} /></div>}
                {state.data.image && <img src={state.data.src} alt="" className="max-h-[420px] rounded-md" />}
                {state.data.audio && <audio controls src={`/api/files/${state.data.assetId}`} className="w-full" />}
              </div>
            )}
          </form>
        ) : <p className="text-xs text-muted">No runnable tools in this module yet.</p>}
      </div>
    </div>
  );
}

'use client';
import { useActionState, useState } from 'react';
import { Plus, Search, Upload } from 'lucide-react';
import { ActionForm, Dialog, Submit, type FormAction } from '@/components/ui-client';
import { btnClass, Field } from '@/components/ui';

export function NewIpDialog({ action, defaultOpen }: { action: FormAction; defaultOpen?: boolean }) {
  return (
    <Dialog title="Create intellectual property" defaultOpen={defaultOpen} trigger={<button className={btnClass('primary')}><Plus size={14} />New IP</button>}>
      {() => (
        <ActionForm action={action} className="space-y-3">
          <Field label="Name"><input name="name" required className="input" placeholder="e.g. Lanternfolk" /></Field>
          <Field label="Tagline"><input name="tagline" className="input" placeholder="One line that captures the world" /></Field>
          <Field label="Logline"><textarea name="logline" rows={3} className="input" placeholder="What is this IP about?" /></Field>
          <p className="text-2xs text-faint">You’ll be taken to the brand bible next. Everything you write there becomes persistent context for every generation in this IP.</p>
          <div className="flex justify-end"><Submit>Create IP</Submit></div>
        </ActionForm>
      )}
    </Dialog>
  );
}

export function BibleForm({ action, sections, values, tagline, logline, canEdit }: { action: FormAction; sections: Record<string, string>; values: Record<string, string>; tagline: string; logline: string; canEdit: boolean }) {
  return (
    <ActionForm action={action} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Tagline"><input name="tagline" defaultValue={tagline} disabled={!canEdit} className="input" /></Field>
        <Field label="Logline"><input name="logline" defaultValue={logline} disabled={!canEdit} className="input" /></Field>
      </div>
      {Object.entries(sections).map(([k, label]) => (
        <Field key={k} label={label}>
          <textarea name={k} defaultValue={values[k] ?? ''} disabled={!canEdit} rows={k === 'vision' || k === 'world' ? 5 : 4} className="input leading-6" placeholder={`Write the ${label.toLowerCase()}…`} />
        </Field>
      ))}
      {canEdit ? (
        <div className="sticky bottom-3 flex items-center justify-end gap-3 rounded-lg border border-line bg-panel/90 p-2 backdrop-blur">
          <span className="text-2xs text-faint">Saving re-indexes the knowledge base so every tool sees the change.</span>
          <Submit pendingLabel="Saving…">Save brand bible</Submit>
        </div>
      ) : (
        <p className="text-xs text-muted">Read only. Your role can’t edit the brand bible.</p>
      )}
    </ActionForm>
  );
}

const MODULES = [['film', 'Film'], ['game', 'Game'], ['social', 'Social'], ['audio', 'Audio'], ['consumer', 'Products'], ['character', 'Character'], ['intelligence', 'Intelligence'], ['workflow', 'Workflows']];

export function RuleForm({ action, characters }: { action: FormAction; characters: { id: string; name: string }[] }) {
  return (
    <ActionForm action={action} reset className="space-y-3">
      <Field label="Rule"><input name="rule" required className="input" placeholder="e.g. Calmlings never have tails." /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Type"><select name="kind" className="input">{['fidelity', 'style', 'restriction', 'tone', 'narrative', 'commercial'].map((k) => <option key={k}>{k}</option>)}</select></Field>
        <Field label="Severity"><select name="severity" className="input"><option value="hard">Hard</option><option value="soft">Soft</option></select></Field>
        <Field label="Character"><select name="character_id" className="input"><option value="">Whole IP</option>{characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      </div>
      <Field label="Prompt hint (positive)" hint="Phrase added to image/video prompts."><input name="prompt_hint" className="input" placeholder="tailless round body" /></Field>
      <Field label="Negative hint" hint="Phrase added to the “strictly avoid” clause."><input name="negative_hint" className="input" placeholder="tails of any kind" /></Field>
      <div>
        <span className="label">Applies to (none = everywhere)</span>
        <div className="flex flex-wrap gap-1.5">
          {MODULES.map(([v, l]) => (
            <label key={v} className="flex cursor-pointer items-center gap-1.5 rounded border border-line px-2 py-1 text-xs has-[:checked]:border-accent/50 has-[:checked]:bg-accent/10"><input type="checkbox" name="applies_to" value={v} className="accent-[rgb(var(--accent))]" />{l}</label>
          ))}
        </div>
      </div>
      <div className="flex justify-end"><Submit>Add rule</Submit></div>
    </ActionForm>
  );
}

export function WorldForm({ action }: { action: FormAction }) {
  return (
    <ActionForm action={action} reset className="space-y-3">
      <Field label="Name"><input name="name" required className="input" placeholder="e.g. The Lantern Market" /></Field>
      <Field label="Description"><textarea name="description" rows={3} className="input" placeholder="Geography, mood, who lives here, visual language…" /></Field>
      <div className="flex justify-end"><Submit>Add world</Submit></div>
    </ActionForm>
  );
}

export function KnowledgeForm({ action }: { action: FormAction }) {
  const [names, setNames] = useState<string[]>([]);
  return (
    <ActionForm action={action} reset className="space-y-3">
      <Field label="Title"><input name="title" className="input" placeholder="e.g. Season one story arcs" /></Field>
      <Field label="Paste text"><textarea name="body" rows={5} className="input leading-6" placeholder="Paste lore, scripts, style notes, brand guidelines…" /></Field>
      <label className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-line px-3 py-3 text-xs text-muted hover:border-faint">
        <Upload size={15} />
        <span className="flex-1 truncate">{names.length ? names.join(', ') : 'Or upload documents, images, video, audio (text and Markdown are indexed; other files are stored privately)'}</span>
        <input type="file" name="files" multiple className="hidden" onChange={(e) => setNames(Array.from(e.target.files ?? []).map((f) => f.name))} />
      </label>
      <div className="flex justify-end"><Submit pendingLabel="Indexing…">Add to knowledge</Submit></div>
    </ActionForm>
  );
}

export function RetrievalTester({ action }: { action: FormAction }) {
  const [state, run] = useActionState(action, null);
  return (
    <div>
      <form action={run} className="flex gap-2">
        <div className="relative flex-1"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" /><input name="q" className="input pl-8" placeholder="Ask the knowledge base, e.g. “what does Mångata sound like?”" /></div>
        <Submit variant="secondary">Retrieve</Submit>
      </form>
      {state && !state.ok && <p className="mt-2 text-xs text-bad">{state.error}</p>}
      {state?.ok && (
        <div className="mt-3 space-y-2">
          {(state.data as any[]).map((h, i) => (
            <div key={i} className="rounded-md border border-line p-2.5">
              <div className="flex items-center justify-between gap-2 text-xs"><span className="font-medium">{h.title}</span><span className="font-mono text-2xs text-faint">{h.score.toFixed(3)} · {h.model}</span></div>
              <p className="mt-1 line-clamp-3 text-xs leading-5 text-muted">{h.content}</p>
            </div>
          ))}
          {!(state.data as any[]).length && <p className="text-xs text-muted">No matching knowledge.</p>}
        </div>
      )}
    </div>
  );
}

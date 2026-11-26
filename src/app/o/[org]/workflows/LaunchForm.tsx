'use client';
import { Play } from 'lucide-react';
import { ActionForm, Submit, type FormAction } from '@/components/ui-client';
import { Field, money } from '@/components/ui';

export function LaunchForm({ action, ips, characters, projects, defaults, estimate, threshold, lines }: {
  action: FormAction; ips: { id: string; name: string }[]; characters: { id: string; name: string; ip_id: string }[]; projects: { id: string; name: string }[];
  defaults?: { brief?: string; projectId?: string; characterIds?: string[]; ipId?: string }; estimate: number; threshold: number; lines: { label: string; cents: number; live: boolean }[];
}) {
  return (
    <ActionForm action={action} className="space-y-3">
      <Field label="Brief"><textarea name="brief" required rows={4} defaultValue={defaults?.brief} className="input leading-6" placeholder="e.g. A 30-second winter short: Blue, Apricus and Kintsugi share a quiet gift by the lantern tree." /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="IP"><select name="ip_id" defaultValue={defaults?.ipId} className="input">{ips.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></Field>
        <Field label="Project"><select name="project_id" defaultValue={defaults?.projectId ?? ''} className="input"><option value="">None</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
      </div>
      <div><span className="label">Characters</span><div className="flex flex-wrap gap-1.5">{characters.map((c) => <label key={c.id} className="flex cursor-pointer items-center gap-1.5 rounded border border-line px-2 py-1 text-xs has-[:checked]:border-accent/50 has-[:checked]:bg-accent/10"><input type="checkbox" name="character_ids" value={c.id} defaultChecked={defaults?.characterIds?.includes(c.id)} />{c.name}</label>)}</div></div>
      <div className="rounded-md border border-line bg-raised/40 p-3 text-xs">
        <div className="flex justify-between font-medium"><span>Estimated cost</span><span className="tabular-nums">{money(estimate)}</span></div>
        <ul className="mt-1.5 space-y-0.5 text-muted">{lines.map((l, i) => <li key={i} className="flex justify-between"><span>{l.label}{!l.live && ' (no live provider: skipped or demonstration)'}</span><span className="tabular-nums">{money(l.cents)}</span></li>)}</ul>
        <p className="mt-2 text-2xs text-faint">{estimate > threshold ? `Above the ${money(threshold)} sign-off threshold: a producer must approve before the run starts.` : `Below the ${money(threshold)} sign-off threshold: the run starts immediately.`}</p>
      </div>
      <Submit pendingLabel="Launching…"><Play size={13} />Launch run</Submit>
    </ActionForm>
  );
}

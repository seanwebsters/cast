'use client';
import Link from 'next/link';
import { useActionState, useState, useTransition } from 'react';
import { Loader2, ShieldCheck, Upload, Wand2 } from 'lucide-react';
import { Submit, ActionForm, type FormAction, type ActionResult } from '@/components/ui-client';
import { Button, cx, DemoTag, Field } from '@/components/ui';

export function GeneratePanel({ action, tools, rules, visual, modelSelect, textModelSelect, org, disabled }: {
  action: FormAction; tools: { id: string; label: string; kind: string }[]; rules: { rule: string; severity: string }[]; visual: string;
  modelSelect: React.ReactNode; textModelSelect: React.ReactNode; org: string; disabled?: boolean;
}) {
  const [tool, setTool] = useState(tools[0].id);
  const [state, run] = useActionState(action, null);
  const kind = tools.find((t) => t.id === tool)?.kind;
  return (
    <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
      <form action={run} className="space-y-4">
        <input type="hidden" name="tool" value={tool} />
        <div>
          <span className="label">Tool</span>
          <div className="flex flex-wrap gap-1.5">
            {tools.map((t) => (
              <button type="button" key={t.id} onClick={() => setTool(t.id)} className={cx('rounded-md border px-2.5 py-1.5 text-xs transition-colors', tool === t.id ? 'border-accent/50 bg-accent/10 text-fg' : 'border-line text-muted hover:text-fg')}>{t.label}</button>
            ))}
          </div>
        </div>
        <Field label="Direction" hint="Leave blank to use the character’s defaults."><textarea name="brief" rows={3} className="input" placeholder={kind === 'text' ? 'e.g. gentle wave hello, then settles into breathing idle' : 'e.g. holding a lantern, snowy evening, gentle smile'} /></Field>
        <Field label="Model">{kind === 'text' ? textModelSelect : modelSelect}</Field>
        <Submit disabled={disabled} pendingLabel={kind === 'text' ? 'Writing…' : 'Generating (≈30s)…'}><Wand2 size={14} />Generate</Submit>
        {disabled && <p className="text-xs text-muted">Your role can’t use generation tools.</p>}
        {state && !state.ok && <p className="rounded-md border border-bad/30 bg-bad/10 px-2.5 py-1.5 text-xs text-bad">{state.error}</p>}
        {state?.ok && (
          <div className="rounded-lg border border-line bg-raised/50 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs">{state.data?.live ? <span className="text-ok">Live generation</span> : <DemoTag label="Demonstration output" />}<span className="text-muted">{state.message}</span></div>
            {state.data?.src && <img src={state.data.src} alt="" className="mb-2 max-h-80 rounded-md" />}
            {state.data?.text && <pre className="max-h-72 overflow-auto whitespace-pre-wrap font-sans text-xs leading-5">{state.data.text}</pre>}
            {state.data?.assetId && <Link href={`/o/${org}/assets/${state.data.assetId}`} className="text-xs text-accent hover:underline">Open in asset library with full provenance →</Link>}
          </div>
        )}
      </form>
      <div className="rounded-lg border border-line bg-raised/30 p-4">
        <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><ShieldCheck size={15} className="text-ok" />Inherited automatically</div>
        <p className="mb-3 text-xs text-muted">Every generation from this tool carries the IP’s approved context. You can’t forget a rule.</p>
        <div className="label">Canonical appearance</div>
        <p className="mb-3 text-xs leading-5">{visual}</p>
        <div className="label">Rules applied ({rules.length})</div>
        <ul className="space-y-1">
          {rules.map((r, i) => <li key={i} className="flex gap-2 text-xs leading-5 text-muted"><span className={cx('mt-0.5 shrink-0 rounded px-1 text-[9px] font-semibold uppercase', r.severity === 'hard' ? 'bg-bad/15 text-bad' : 'bg-fg/10')}>{r.severity}</span>{r.rule}</li>)}
        </ul>
      </div>
    </div>
  );
}

export function ReviewButton({ run }: { run: () => Promise<ActionResult> }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionResult | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => setMsg(await run()))}>{pending ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}{pending ? 'Reviewing…' : 'Run review'}</Button>
      {msg && <span className={cx('max-w-[220px] text-right text-2xs', msg.ok ? 'text-muted' : 'text-bad')}>{msg.ok ? msg.message : msg.error}</span>}
    </span>
  );
}

export function ReferenceUpload({ action }: { action: FormAction }) {
  const [name, setName] = useState('');
  return (
    <ActionForm action={action} reset className="flex flex-wrap items-end gap-2">
      <Field label="Slot" className="w-40">
        <select name="role" className="input"><option value="reference_front">Front reference</option><option value="reference_side">Side reference</option><option value="reference_rear">Rear reference</option><option value="expression">Expression</option><option value="pose">Approved pose</option><option value="model3d">3D model file</option></select>
      </Field>
      <label className="flex h-[30px] min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md border border-dashed border-line px-2.5 text-xs text-muted hover:border-faint">
        <Upload size={13} /><span className="truncate">{name || 'Choose image or .glb/.fbx file'}</span>
        <input type="file" name="file" className="hidden" onChange={(e) => setName(e.target.files?.[0]?.name ?? '')} />
      </label>
      <Submit size="sm" variant="secondary">Upload</Submit>
    </ActionForm>
  );
}

export function VoiceSample({ action, available }: { action: FormAction; available: boolean }) {
  const [state, run] = useActionState(action, null);
  if (!available) return <p className="text-xs text-muted">Connect a voice provider (OpenAI voice is supported; ElevenLabs is planned) to audition this voice profile.</p>;
  return (
    <form action={run} className="space-y-2">
      <input name="text" className="input" placeholder="Line to audition (optional)" />
      <Submit size="sm" variant="secondary" pendingLabel="Synthesising…">Generate voice sample</Submit>
      {state && !state.ok && <p className="text-xs text-bad">{state.error}</p>}
      {state?.ok && state.data?.assetId && <audio controls src={`/api/files/${state.data.assetId}`} className="mt-1 h-9 w-full" />}
    </form>
  );
}

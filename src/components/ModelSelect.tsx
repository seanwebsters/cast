import type { ModelOption } from '@/lib/ai/gateway';

const LABEL: Record<ModelOption['status'], string> = { live: '', not_configured: ' (not connected)', restricted: ' (restricted by policy)', planned: ' (adapter planned)', demo: ' (demonstration)' };

/** Model picker fed by the AI gateway catalogue. Unavailable models are listed but disabled. */
export function ModelSelect({ options, name = 'model', defaultValue = 'auto', className }: { options: ModelOption[]; name?: string; defaultValue?: string; className?: string }) {
  const live = options.filter((o) => o.status === 'live');
  return (
    <select name={name} defaultValue={defaultValue} className={className ?? 'input'}>
      <option value="auto">Auto: {live[0] ? `${live[0].providerName} · ${live[0].label}` : 'demonstration fallback'}</option>
      {options.filter((o) => o.status !== 'demo').map((o) => (
        <option key={o.ref} value={o.ref} disabled={o.status !== 'live'}>
          {o.providerName} · {o.label}{LABEL[o.status]}
        </option>
      ))}
    </select>
  );
}

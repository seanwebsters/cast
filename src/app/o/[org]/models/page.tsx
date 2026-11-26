import { getCtx, can, staffOnly } from '@/lib/server/ctx';
import { PROVIDERS } from '@/lib/ai/gateway';
import { CAPABILITY_LABEL } from '@/lib/ai/types';
import { Badge, PageHeader, Panel, cx } from '@/components/ui';

export const metadata = { title: 'AI Gateway' };

export default async function ModelsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const allowed = ctx.org.settings.allowedProviders ?? [];
  const status = (p: (typeof PROVIDERS)[number]) =>
    p.kind === 'planned' ? (['Adapter planned', 'neutral'] as const)
      : p.kind === 'demo' ? (['Demonstration only', 'warn'] as const)
      : !p.configured() ? (['Not connected', 'neutral'] as const)
      : allowed.length && !allowed.includes(p.id) ? (['Restricted by policy', 'bad'] as const)
      : (['Live', 'ok'] as const);
  const live = PROVIDERS.filter((p) => status(p)[0] === 'Live');
  return (
    <>
      <PageHeader
        title="AI Model Gateway"
        sub="One provider-agnostic layer for every model call. Adapters can be added or replaced without touching product code. Keys live only in server environment variables and are never sent to the browser."
      />
      <div className="mb-5 grid gap-3 md:grid-cols-4">
        {[['Live providers', String(live.length)], ['Registered adapters', String(PROVIDERS.length)], ['Rate limit', `${process.env.CAST_RATE_LIMIT_RPM ?? 60} req/min per provider`], ['Retries', '2 with exponential backoff']].map(([l, v]) => <Panel key={l} className="p-4"><div className="text-xs text-muted">{l}</div><div className="mt-1 text-lg font-semibold">{v}</div></Panel>)}
      </div>
      <div className="space-y-3">
        {PROVIDERS.map((p) => {
          const [label, tone] = status(p);
          return (
            <Panel key={p.id} className={cx('p-4', p.kind === 'planned' && 'opacity-80')}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[15px] font-semibold">{p.name}<Badge tone={tone}>{label}</Badge></div>
                  <div className="mt-1.5 flex flex-wrap gap-1">{p.capabilities.map((c) => <Badge key={c}>{CAPABILITY_LABEL[c]}</Badge>)}</div>
                </div>
                {p.envKeys.length > 0 && <div className="text-right text-2xs text-faint">Server env: {p.envKeys.map((k) => <code key={k} className="ml-1 rounded bg-fg/[0.06] px-1 font-mono">{k}</code>)}</div>}
              </div>
              <div className="mt-3 grid gap-4 md:grid-cols-[1.3fr_1fr]">
                <table className="w-full text-xs">
                  <tbody className="divide-y divide-line">
                    {p.models.map((m) => (
                      <tr key={m.id}>
                        <td className="py-1.5 pr-2">{m.label}<div className="font-mono text-2xs text-faint">{m.id}</div></td>
                        <td className="text-muted">{m.capability.map((c) => CAPABILITY_LABEL[c]).join(', ')}</td>
                        <td className="text-right tabular-nums text-muted">
                          {m.price.perImage != null ? `$${(m.price.perImage / 100).toFixed(2)}/image` : m.price.inPerMTok != null ? `$${(m.price.inPerMTok / 100).toFixed(2)} in · $${((m.price.outPerMTok ?? 0) / 100).toFixed(2)} out /MTok` : m.price.perMChar != null ? `$${(m.price.perMChar / 100).toFixed(0)}/M chars` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="rounded-md border border-line bg-raised/40 p-3 text-xs leading-5 text-muted"><div className="label">Data policy</div>{p.dataPolicy}</div>
              </div>
            </Panel>
          );
        })}
      </div>
      <p className="mt-4 text-2xs text-faint">Prices are estimated list prices for budgeting; confirm against your provider agreements. {can(ctx, 'admin.manage') ? 'Restrict which providers this organisation may use in Organisation → Governance.' : ''}</p>
    </>
  );
}

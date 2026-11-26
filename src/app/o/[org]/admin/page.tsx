import { notFound } from 'next/navigation';
import { CheckCircle2, CircleDashed } from 'lucide-react';
import { getCtx, tx, can } from '@/lib/server/ctx';
import { dbKind } from '@/lib/db';
import { PROVIDERS } from '@/lib/ai/gateway';
import { Avatar, Badge, Field, fmtDate, PageHeader, Panel, PanelHeader, Tabs, cx } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui-client';
import { setPlan, updateGovernance, updateWorkspace } from './actions';

export const metadata = { title: 'Organisation' };

const PLANS = [
  { id: 'enterprise_trial', name: 'Enterprise trial', price: 'Evaluation', points: ['All modules', 'Up to 25 seats', 'Demonstration content'] },
  { id: 'enterprise', name: 'Enterprise', price: 'Annual licence', points: ['Unlimited IPs', 'Department budgets', 'Usage-based AI pass-through'] },
  { id: 'enterprise_plus', name: 'Enterprise+', price: 'Annual licence', points: ['Private deployment option', 'Custom model adapters', 'Dedicated support'] },
  { id: 'white_label', name: 'White label', price: 'Partner agreement', points: ['Your brand on CAST', 'Sub-tenant workspaces', 'Custom domain'] },
];

export default async function AdminPage({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ tab?: string; action?: string }> }) {
  const { org } = await params;
  const sp = await searchParams;
  const tab = sp.tab ?? 'workspace';
  const ctx = await getCtx(org);
  if (!can(ctx, 'audit.view') && !can(ctx, 'admin.manage')) notFound();
  const admin = can(ctx, 'admin.manage');
  const d = await tx(ctx, async (q) => ({
    org: await q.one(`select * from organisations where id = $1`, [ctx.org.id]),
    stats: await q.one(`select (select count(*) from memberships)::int as seats, (select count(*) from ips)::int as ips, (select count(*) from assets)::int as assets, (select coalesce(sum(size_bytes),0) from assets)::float8 as bytes`),
    audit: tab === 'audit' ? await q.query(`select a.*, u.name, u.avatar_hue from audit_log a left join users u on u.id = a.actor_id ${sp.action ? `where a.action like $1` : ''} order by a.created_at desc limit 200`, sp.action ? [`${sp.action}%`] : []) : [],
  }));
  const s = d.org.settings ?? {};
  const b = d.org.branding ?? {};
  const kind = await dbKind();
  const base = `/o/${org}/admin`;

  return (
    <>
      <PageHeader title="Organisation" sub={`${d.org.name} is one isolated customer workspace on CAST. Its users, permissions, brand rules, assets, AI memory and pipelines are never visible to any other organisation.`} />
      <Tabs base={base} active={tab} tabs={[{ id: 'workspace', label: 'Workspace & branding' }, { id: 'subscription', label: 'Subscription' }, { id: 'governance', label: 'Governance' }, { id: 'security', label: 'Security & compliance' }, { id: 'audit', label: 'Audit log' }]} />

      {tab === 'workspace' && (
        <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
          <Panel className="p-5">
            <ActionForm action={updateWorkspace.bind(null, org)} className="space-y-4">
              <Field label="Workspace name"><input name="name" defaultValue={d.org.name} disabled={!admin} className="input" /></Field>
              <Field label="Workspace URL" hint="Slugs are permanent identifiers."><input value={`/o/${d.org.slug}`} disabled className="input font-mono" /></Field>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Wordmark"><input name="wordmark" defaultValue={b.wordmark ?? d.org.name} disabled={!admin} className="input" /></Field>
                <Field label="Brand accent"><input name="accent" type="color" defaultValue={b.accent ?? '#7C8CFF'} disabled={!admin} className="input h-[30px] p-0.5" /></Field>
                <Field label="Logo hue (0–360)"><input name="logoHue" type="number" min={0} max={360} defaultValue={b.logoHue ?? 205} disabled={!admin} className="input" /></Field>
              </div>
              <p className="text-2xs text-faint">Custom branding applies to the workspace switcher and exports. Full white-label theming (custom domain, logo upload, product name) ships with the white-label plan.</p>
              {admin && <div className="flex justify-end"><Submit>Save workspace</Submit></div>}
            </ActionForm>
          </Panel>
          <Panel className="p-5">
            <div className="label">Workspace</div>
            <div className="grid grid-cols-2 gap-3 text-[13px]">
              {[['Seats', d.stats.seats], ['IPs', d.stats.ips], ['Assets', d.stats.assets], ['Stored', `${(d.stats.bytes / 1e6).toFixed(1)} MB`], ['Created', fmtDate(d.org.created_at, { dateStyle: 'medium' })], ['Database', kind === 'pglite' ? 'Embedded (local)' : 'PostgreSQL']].map(([l, v]) => <div key={l as string} className="rounded-md border border-line p-2.5"><div className="text-2xs text-faint">{l}</div><div className="mt-0.5 font-medium">{v}</div></div>)}
            </div>
          </Panel>
        </div>
      )}

      {tab === 'subscription' && (
        <div className="space-y-5">
          <div className="rounded-md border border-warn/30 bg-warn/[0.06] px-3 py-2 text-xs text-warn">Billing is not connected in this build. Plans configure entitlements only; no payment is taken. Usage is metered per generation in Usage & Costs, ready for usage-based billing.</div>
          <ActionForm action={setPlan.bind(null, org)}>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {PLANS.map((p) => (
                <label key={p.id} className={cx('cursor-pointer rounded-lg border p-4 transition-colors', d.org.plan === p.id ? 'border-accent/60 bg-accent/[0.06]' : 'border-line bg-panel hover:border-faint/50')}>
                  <input type="radio" name="plan" value={p.id} defaultChecked={d.org.plan === p.id} disabled={!can(ctx, 'admin.billing')} className="sr-only" />
                  <div className="flex items-center justify-between"><span className="text-[14px] font-semibold">{p.name}</span>{d.org.plan === p.id && <Badge tone="accent">Current</Badge>}</div>
                  <div className="mt-0.5 text-xs text-muted">{p.price}</div>
                  <ul className="mt-3 space-y-1">{p.points.map((x) => <li key={x} className="flex gap-1.5 text-xs text-muted"><CheckCircle2 size={12} className="mt-0.5 text-ok" />{x}</li>)}</ul>
                </label>
              ))}
            </div>
            {can(ctx, 'admin.billing') && <div className="mt-3 flex justify-end"><Submit>Save configuration</Submit></div>}
          </ActionForm>
        </div>
      )}

      {tab === 'governance' && (
        <Panel className="max-w-4xl p-5">
          <ActionForm action={updateGovernance.bind(null, org)} className="space-y-5">
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Generation history retention (days)" hint="Prompts older than this are redacted."><input name="retentionDays" type="number" min={30} defaultValue={s.retentionDays ?? 365} disabled={!admin} className="input" /></Field>
              <Field label="Spend sign-off threshold (USD)" hint="Workflow runs estimated above this need approval."><input name="threshold" inputMode="decimal" defaultValue={((s.approvalSpendThresholdCents ?? 500) / 100).toString()} disabled={!admin} className="input" /></Field>
              <Field label="Provider data policy"><select name="dataPolicy" defaultValue={s.dataPolicy ?? 'no-training-only'} disabled={!admin} className="input"><option value="no-training-only">Only providers that don’t train on our data</option><option value="standard">Provider defaults</option></select></Field>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Knowledge embeddings" hint="Live sends text to the embedding provider; local keeps everything in your database."><select name="embeddingModel" defaultValue={s.embeddingModel ?? 'local'} disabled={!admin} className="input"><option value="local">Local lexical (no data leaves CAST)</option><option value="live">Live neural (OpenAI text-embedding-3-small)</option></select></Field>
              <label className="mt-5 flex items-center gap-2 text-[13px]"><input type="checkbox" name="demoOutputs" defaultChecked={s.features?.demoOutputs !== false} disabled={!admin} />Allow labelled demonstration outputs when no provider is connected</label>
            </div>
            <div>
              <label className="mb-2 flex items-center gap-2 text-[13px] font-medium"><input type="checkbox" name="restrict" defaultChecked={(s.allowedProviders ?? []).length > 0} disabled={!admin} />Restrict AI providers to an approved list</label>
              <div className="flex flex-wrap gap-1.5">{PROVIDERS.filter((p) => p.kind !== 'demo').map((p) => <label key={p.id} className="flex items-center gap-1.5 rounded border border-line px-2 py-1 text-xs has-[:checked]:border-accent/50 has-[:checked]:bg-accent/10"><input type="checkbox" name="allowedProviders" value={p.id} defaultChecked={(s.allowedProviders ?? []).includes(p.id)} disabled={!admin} />{p.name}</label>)}</div>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-md border border-line p-3 text-xs text-muted"><span>Enterprise SSO (SAML / OIDC) enforcement</span><Badge>Not yet available</Badge></div>
            {admin && <div className="flex justify-end"><Submit>Save governance</Submit></div>}
          </ActionForm>
        </Panel>
      )}

      {tab === 'security' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel>
            <PanelHeader title="Controls in this build" />
            <ul className="space-y-2.5 px-4 pb-4 text-[13px]">
              {[
                'Multi-tenant isolation: Postgres row-level security on every tenant table, enforced for the application role',
                'Application-layer membership checks on every request; non-members get 404s',
                'Role-based access control with six roles and an external-collaborator project scope',
                'Private asset storage, streamed only through authenticated, tenant-scoped requests',
                'Separation of duties on approvals (requesters cannot approve their own requests)',
                'Append-only audit log (the application role cannot update or delete entries)',
                'scrypt password hashing, hashed session tokens, httpOnly cookies, login throttling',
                'Provider credentials only in server environment variables',
                'Provider allow-list, data policies, budgets with hard stops, retention controls',
              ].map((x) => <li key={x} className="flex gap-2"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-ok" />{x}</li>)}
            </ul>
          </Panel>
          <Panel>
            <PanelHeader title="Designed for, not yet in place" />
            <ul className="space-y-2.5 px-4 pb-4 text-[13px] text-muted">
              {['Enterprise SSO (SAML, OIDC) and SCIM provisioning', 'Private / single-tenant deployments and customer-managed keys', 'Data residency selection per organisation', 'Third-party compliance certifications: CAST has not obtained SOC 2, ISO 27001 or similar, and makes no such claim', 'Malware scanning of uploads', 'Automated retention deletion of assets'].map((x) => <li key={x} className="flex gap-2"><CircleDashed size={14} className="mt-0.5 shrink-0 text-faint" />{x}</li>)}
            </ul>
          </Panel>
        </div>
      )}

      {tab === 'audit' && (
        <Panel className="overflow-x-auto">
          <div className="flex flex-wrap gap-1 border-b border-line p-3">
            {['', 'asset', 'approval', 'workflow', 'rule', 'member', 'org', 'intelligence', 'consistency'].map((a) => <a key={a} href={`${base}?tab=audit${a ? `&action=${a}` : ''}`} className={cx('rounded-md px-2 py-1 text-xs', (sp.action ?? '') === a ? 'bg-fg/10' : 'text-muted hover:text-fg')}>{a || 'All'}</a>)}
          </div>
          <table className="w-full min-w-[760px] text-[12.5px]">
            <tbody className="divide-y divide-line">
              {d.audit.map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap px-4 py-2 text-muted">{fmtDate(a.created_at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="whitespace-nowrap"><span className="flex items-center gap-1.5">{a.name ? <Avatar name={a.name} hue={a.avatar_hue} size={18} /> : null}{a.name ?? 'System'}</span></td>
                  <td><code className="rounded bg-fg/[0.06] px-1.5 py-0.5 font-mono text-2xs">{a.action}</code></td>
                  <td className="pr-4 text-muted">{a.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </>
  );
}

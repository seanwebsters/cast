import Link from 'next/link';
import { getCtx, tx, staffOnly } from '@/lib/server/ctx';
import { canDecide, ROLE_LABEL } from '@/lib/auth/rbac';
import { Avatar, Badge, Empty, PageHeader, Panel, Status, Tabs, Thumb, timeAgo } from '@/components/ui';
import { ActionForm, Submit } from '@/components/ui-client';
import { decide } from './actions';

export const metadata = { title: 'Approvals' };
const KIND: Record<string, [string, any]> = { asset: ['Creative', 'accent'], publish: ['Publish', 'violet'], spend: ['Spend', 'warn'], workflow_gate: ['Workflow gate', 'accent'], irreversible: ['Irreversible', 'bad'] };

export default async function ApprovalsPage({ params, searchParams }: { params: Promise<{ org: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { org } = await params;
  const tab = (await searchParams).tab ?? 'pending';
  const ctx = await getCtx(org);
  staffOnly(ctx);
  const rows = await tx(ctx, (q) =>
    q.query(
      `select a.*, r.name as requester, r.avatar_hue as r_hue, d.name as decider from approvals a left join users r on r.id = a.requested_by left join users d on d.id = a.decided_by
        where ${tab === 'pending' ? `a.status = 'pending'` : `a.status <> 'pending'`} order by coalesce(a.decided_at, a.created_at) desc limit 100`,
    ),
  );
  const link = (a: any) => a.subject_type === 'asset' ? `/o/${org}/assets/${a.subject_id}` : a.subject_type === 'project' ? `/o/${org}/projects/${a.subject_id}` : a.subject_type === 'workflow_run' ? `/o/${org}/workflows/runs/${a.subject_id}` : a.meta?.runId ? `/o/${org}/workflows/runs/${a.meta.runId}` : null;
  return (
    <>
      <PageHeader title="Approvals" sub="Nothing is published, no significant cost is incurred and no irreversible change is made without a human decision. Every decision is recorded in the audit log." />
      <Tabs base={`/o/${org}/approvals`} active={tab} tabs={[{ id: 'pending', label: 'Pending' }, { id: 'decided', label: 'Decided' }]} />
      <div className="space-y-3">
        {rows.map((a) => {
          const [kl, kt] = KIND[a.kind] ?? [a.kind, 'neutral'];
          const mayDecide = a.status === 'pending' && canDecide(ctx.role, a.required_role) && (a.requested_by !== ctx.user.id || ctx.role === 'org_admin');
          const href = link(a);
          return (
            <Panel key={a.id} className="flex flex-col gap-4 p-4 md:flex-row">
              <Thumb src={a.thumb_url} alt="" className="h-24 w-full shrink-0 md:w-40" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><Badge tone={kt}>{kl}</Badge><Status s={a.status} /><span className="text-2xs text-faint">needs {ROLE_LABEL[a.required_role as keyof typeof ROLE_LABEL]}</span></div>
                <div className="mt-1.5 text-[14px] font-medium">{href ? <Link href={href} className="hover:underline">{a.title}</Link> : a.title}</div>
                {a.detail && <p className="mt-1 text-xs leading-5 text-muted">{a.detail}</p>}
                <div className="mt-2 flex items-center gap-1.5 text-2xs text-faint">{a.requester && <Avatar name={a.requester} hue={a.r_hue} size={16} />}Requested by {a.requester ?? 'system'} · {timeAgo(a.created_at)}{a.decider && ` · ${a.status} by ${a.decider} ${timeAgo(a.decided_at)}`}</div>
                {a.decision_note && <p className="mt-1.5 rounded border-l-2 border-line pl-2 text-xs italic text-muted">{a.decision_note}</p>}
              </div>
              {a.status === 'pending' && (
                <div className="w-full shrink-0 md:w-64">
                  {mayDecide ? (
                    <ActionForm action={decide.bind(null, org, a.id)} className="space-y-2">
                      <textarea name="note" rows={2} placeholder="Note (optional)" className="input text-xs" />
                      <div className="flex gap-2"><Submit name="decision" value="approved" size="sm" className="flex-1">Approve</Submit><Submit name="decision" value="rejected" size="sm" variant="danger" className="flex-1">Reject</Submit></div>
                    </ActionForm>
                  ) : (
                    <p className="text-xs text-muted">{a.requested_by === ctx.user.id ? 'You requested this. Someone else must decide.' : `Waiting for a ${ROLE_LABEL[a.required_role as keyof typeof ROLE_LABEL].toLowerCase()}.`}</p>
                  )}
                </div>
              )}
            </Panel>
          );
        })}
        {!rows.length && <Panel><Empty title={tab === 'pending' ? 'Nothing waiting for a decision' : 'No decisions yet'} /></Panel>}
      </div>
    </>
  );
}

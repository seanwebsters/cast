'use server';
import { revalidatePath } from 'next/cache';
import { getCtx, tx } from '@/lib/server/ctx';
import { act, str } from '@/lib/server/action';
import { audit } from '@/lib/audit';
import { canDecide } from '@/lib/auth/rbac';
import { onApprovalDecided } from '@/lib/workflows/engine';
import type { ActionResult } from '@/components/ui-client';

/**
 * Human-in-the-loop decision. Enforces role thresholds and separation of
 * duties (nobody approves their own request), then applies the side effect.
 */
export async function decide(org: string, approvalId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    const decision = str(fd, 'decision');
    if (decision !== 'approved' && decision !== 'rejected') return { ok: false, error: 'Choose approve or reject.' };
    const note = str(fd, 'note').slice(0, 1000) || null;
    const msg = await tx(ctx, async (q) => {
      const a = await q.one(`select * from approvals where id = $1 for update`, [approvalId]);
      if (!a) throw new Error('Approval not found');
      if (a.status !== 'pending') throw new Error('This approval has already been decided.');
      if (!canDecide(ctx.role, a.required_role)) throw new Error(`This needs a ${a.required_role.replace('_', ' ')} or above.`);
      if (a.requested_by === ctx.user.id && ctx.role !== 'org_admin') throw new Error('Separation of duties: you can’t approve your own request.');
      await q.query(`update approvals set status = $2, decided_by = $3, decided_at = now(), decision_note = $4 where id = $1`, [approvalId, decision, ctx.user.id, note]);
      const ok = decision === 'approved';
      let effect = '';
      if (a.kind === 'asset' && a.subject_type === 'asset') {
        await q.query(`update assets set status = $2 where id = $1`, [a.subject_id, ok ? 'approved' : 'rejected']);
        effect = ok ? 'Asset approved.' : 'Asset rejected.';
      } else if (a.kind === 'publish' && a.subject_type === 'project' && ok) {
        await q.query(`update projects set status = 'released', progress = 100, release_date = coalesce(release_date, current_date) where id = $1`, [a.subject_id]);
        effect = 'Project marked released.';
      } else if (a.kind === 'publish' && a.subject_type === 'asset') {
        await q.query(`update assets set status = $2, tags = case when $3 then array_append(array_remove(tags, 'published'), 'published') else tags end where id = $1`, [a.subject_id, ok ? 'approved' : 'rejected', ok]);
        effect = ok ? 'Cleared for publishing. CAST does not post to external platforms yet; publish from your scheduling tool.' : '';
      } else if (a.subject_type === 'workflow_run' || a.subject_type === 'workflow_step') {
        await onApprovalDecided(q, ctx.org.id, a, ok);
        effect = ok ? 'The workflow run will continue.' : 'The workflow run has been stopped.';
      } else if (a.kind === 'irreversible' || a.kind === 'spend') {
        effect = ok ? 'Recorded. The responsible team can now carry out the action.' : 'Recorded.';
      }
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: `approval.${decision}`, targetType: a.subject_type, targetId: a.subject_id, summary: `${ok ? 'Approved' : 'Rejected'} “${a.title}”${note ? `: ${note}` : ''}`, meta: { approvalId } });
      return effect;
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true, message: `${decision === 'approved' ? 'Approved' : 'Rejected'}. ${msg}` };
  });
}

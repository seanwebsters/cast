import { json, type Q } from '@/lib/db';

/** Append to the tenant's immutable audit log. Must be called inside a tenant transaction. */
export async function audit(
  q: Q,
  a: { orgId: string; actorId: string | null; action: string; targetType?: string; targetId?: string | null; summary: string; meta?: unknown },
) {
  await q.query(
    `insert into audit_log(org_id, actor_id, action, target_type, target_id, summary, meta) values ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
    [a.orgId, a.actorId, a.action, a.targetType ?? null, a.targetId ?? null, a.summary, json(a.meta ?? {})],
  );
}

import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { systemTx, tenantTx, type Q } from '@/lib/db';
import { roleCan, type Permission, type Role } from '@/lib/auth/rbac';
import { currentUser, type SessionUser } from './session';

export interface OrgInfo {
  id: string;
  slug: string;
  name: string;
  plan: string;
  branding: { accent?: string; wordmark?: string; logoHue?: number };
  settings: OrgSettings;
}
export interface OrgSettings {
  allowedProviders?: string[];          // empty/undefined = all configured providers
  retentionDays?: number;               // generation-history retention
  approvalSpendThresholdCents?: number; // runs estimated above this need sign-off
  dataPolicy?: 'standard' | 'no-training-only';
  features?: Record<string, boolean>;
  ssoRequired?: boolean;
}
export interface Ctx {
  user: SessionUser;
  org: OrgInfo;
  role: Role;
  department: string | null;
  scope: { projectIds?: string[] };
}

export class ForbiddenError extends Error {
  constructor(public permission: string) {
    super(`You do not have permission to ${permission}`);
  }
}

/**
 * Resolve the request's tenant context. 404s (rather than 403s) when the user
 * is not a member, so the existence of other organisations is never revealed.
 */
export const getCtx = cache(async (orgSlug: string): Promise<Ctx> => {
  const user = await currentUser();
  if (!user) redirect(`/login?next=/o/${encodeURIComponent(orgSlug)}`);
  const row = await systemTx((q) =>
    q.one(
      `select o.id, o.slug, o.name, o.plan, o.branding, o.settings, m.role, m.department, m.scope
         from organisations o join memberships m on m.org_id = o.id
        where o.slug = $1 and m.user_id = $2`,
      [orgSlug, user.id],
    ),
  );
  if (!row) notFound();
  return {
    user,
    org: { id: row.id, slug: row.slug, name: row.name, plan: row.plan, branding: row.branding ?? {}, settings: row.settings ?? {} },
    role: row.role,
    department: row.department,
    scope: row.scope ?? {},
  };
});

export const can = (ctx: Ctx, p: Permission) => roleCan(ctx.role, p);

/** External collaborators only see their assigned projects and assets. */
export function staffOnly(ctx: Ctx) {
  if (ctx.role === 'collaborator') notFound();
}
export function assertCan(ctx: Ctx, p: Permission) {
  if (!roleCan(ctx.role, p)) throw new ForbiddenError(p);
}

/** Run tenant-scoped SQL for this request's organisation. */
export function tx<T>(ctx: Ctx, fn: (q: Q) => Promise<T>) {
  return tenantTx(ctx.org.id, ctx.user.id, fn);
}

/**
 * SQL predicate limiting rows to an external collaborator's assigned projects.
 * Pushes its parameter onto `params` and returns the fragment (always `true` for staff).
 */
export function scopeClause(ctx: Ctx, column: string, params: unknown[]) {
  if (ctx.role !== 'collaborator') return 'true';
  params.push(ctx.scope.projectIds ?? []);
  return `${column} = any($${params.length}::uuid[])`;
}

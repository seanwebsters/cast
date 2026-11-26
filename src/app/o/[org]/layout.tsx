import { AppShell } from '@/components/shell/AppShell';
import { getCtx, tx } from '@/lib/server/ctx';
import { userOrgs } from '@/lib/server/session';
import { ROLE_LABEL } from '@/lib/auth/rbac';
import { ensureInlineRunner } from '@/lib/jobs/runner';
import { signOut } from '@/app/actions/auth';

export const dynamic = 'force-dynamic';

export default async function OrgLayout({ children, params }: { children: React.ReactNode; params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await getCtx(org);
  ensureInlineRunner();
  const [orgs, pending] = await Promise.all([
    userOrgs(ctx.user.id),
    tx(ctx, (q) => q.one<{ n: number }>(`select count(*)::int as n from approvals where status = 'pending'`)),
  ]);
  return (
    <AppShell
      org={{ slug: ctx.org.slug, name: ctx.org.name, logoHue: ctx.org.branding.logoHue }}
      orgs={orgs}
      user={ctx.user}
      roleLabel={ROLE_LABEL[ctx.role]}
      pendingApprovals={pending?.n ?? 0}
      signOut={signOut}
      restricted={ctx.role === 'collaborator'}
    >
      {children}
    </AppShell>
  );
}

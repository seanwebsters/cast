import { NextResponse } from 'next/server';
import { isUuid, systemTx, tenantTx } from '@/lib/db';
import { currentUser } from '@/lib/server/session';
import { storage } from '@/lib/storage';

export const dynamic = 'force-dynamic';

/**
 * Streams a privately stored asset. The asset is looked up through a tenant
 * transaction for each organisation the user belongs to, so RLS guarantees a
 * user can only ever fetch files from their own workspaces.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new NextResponse('Not found', { status: 404 });
  const user = await currentUser();
  if (!user) return new NextResponse('Unauthorised', { status: 401 });
  const memberships = await systemTx((q) => q.query<{ org_id: string; role: string; scope: any }>(`select org_id, role, scope from memberships where user_id = $1`, [user.id]));
  for (const m of memberships) {
    const a = await tenantTx(m.org_id, user.id, (q) => q.one(`select id, title, storage_key, mime, project_id from assets where id = $1`, [id]));
    if (!a?.storage_key) continue;
    if (m.role === 'collaborator' && !(m.scope?.projectIds ?? []).includes(a.project_id)) break;
    const data = await storage().get(a.storage_key);
    const download = new URL(req.url).searchParams.has('download');
    const ext = (a.mime ?? '').split('/')[1]?.replace('mpeg', 'mp3').replace('markdown', 'md') ?? 'bin';
    return new NextResponse(new Uint8Array(data), {
      headers: {
        'Content-Type': a.mime ?? 'application/octet-stream',
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'",
        ...(download ? { 'Content-Disposition': `attachment; filename="${a.title.replace(/[^\w .-]/g, '_').slice(0, 80)}.${ext}"` } : {}),
      },
    });
  }
  return new NextResponse('Not found', { status: 404 });
}

import { NextResponse } from 'next/server';
import { getCtx, tx, scopeClause } from '@/lib/server/ctx';

export const dynamic = 'force-dynamic';

/** Universal search for the command bar. Tenant-scoped by RLS; collaborators see only their projects' assets. */
export async function GET(req: Request, { params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await getCtx(org);
  const q = new URL(req.url).searchParams.get('q')?.trim().slice(0, 100) ?? '';
  if (!q) return NextResponse.json({ hits: [] });
  const like = `%${q.replace(/[%_]/g, '')}%`;
  const base = `/o/${org}`;
  const hits = await tx(ctx, async (db) => {
    const staff = ctx.role !== 'collaborator';
    const ips = staff ? await db.query(`select id, slug, name, tagline, cover_url from ips where name ilike $1 or tagline ilike $1 limit 3`, [like]) : [];
    const chars = staff ? await db.query(`select c.id, c.name, c.tagline, c.cover_url, i.slug as ip from characters c join ips i on i.id = c.ip_id where c.name ilike $1 or c.tagline ilike $1 limit 5`, [like]) : [];
    const p1: unknown[] = [like];
    const projects = await db.query(`select id, name, format, cover_url from projects where (name ilike $1 or format ilike $1) and ${scopeClause(ctx, 'id', p1)} limit 5`, p1);
    const p2: unknown[] = [like];
    const assets = await db.query(`select id, title, kind, public_url, storage_key from assets where (title ilike $1 or $1 ilike any(select '%' || t || '%' from unnest(tags) t)) and ${scopeClause(ctx, 'project_id', p2)} order by created_at desc limit 6`, p2);
    const wfs = staff ? await db.query(`select id, name, description from workflows where name ilike $1 limit 3`, [like]) : [];
    return [
      ...ips.map((r) => ({ type: 'ip', id: r.id, title: r.name, sub: r.tagline, href: `${base}/ips/${r.slug}`, thumb: r.cover_url })),
      ...chars.map((r) => ({ type: 'character', id: r.id, title: r.name, sub: r.tagline, href: `${base}/characters/${r.id}`, thumb: r.cover_url })),
      ...projects.map((r) => ({ type: 'project', id: r.id, title: r.name, sub: r.format, href: `${base}/projects/${r.id}`, thumb: r.cover_url })),
      ...assets.map((r) => ({ type: 'asset', id: r.id, title: r.title, sub: r.kind, href: `${base}/assets/${r.id}`, thumb: r.kind === 'image' ? (r.storage_key ? `/api/files/${r.id}` : r.public_url) : null })),
      ...wfs.map((r) => ({ type: 'workflow', id: r.id, title: r.name, sub: r.description, href: `${base}/workflows/${r.id}` })),
    ];
  });
  return NextResponse.json({ hits });
}

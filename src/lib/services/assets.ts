import fs from 'node:fs/promises';
import path from 'node:path';
import { json, tenantTx, type Q } from '@/lib/db';
import { audit } from '@/lib/audit';
import { newKey, sha256, storage } from '@/lib/storage';
import { localEmbed } from '@/lib/ai/local-embed';

export const assetEmbedding = (a: { title: string; description?: string | null; tags?: string[]; textContent?: string | null; provenance?: any }) =>
  `[${localEmbed([a.title, a.description, (a.tags ?? []).join(' '), a.provenance?.prompt, a.textContent?.slice(0, 3000)].filter(Boolean).join('\n')).map((x) => x.toFixed(6)).join(',')}]`;

export interface NewAsset {
  orgId: string;
  userId: string | null;
  ipId?: string | null;
  projectId?: string | null;
  kind: 'image' | 'video' | 'audio' | 'document' | 'model3d' | 'file' | 'text';
  title: string;
  description?: string | null;
  data?: Buffer;
  filename?: string;
  mime?: string;
  publicUrl?: string | null;
  textContent?: string | null;
  tags?: string[];
  status?: 'draft' | 'in_review' | 'approved' | 'rejected';
  rights?: Record<string, unknown>;
  provenance: Record<string, unknown>;
  isDemo?: boolean;
  characterIds?: string[];
  parentId?: string | null;
}

/** Store bytes (if any) privately, then insert the asset row with full provenance. */
export async function createAsset(a: NewAsset): Promise<{ id: string; duplicateOf: { id: string; title: string } | null }> {
  let key: string | null = null;
  let hash: string | null = null;
  if (a.data) {
    hash = sha256(a.data);
    key = newKey(a.orgId, a.filename ?? `${a.kind}.${(a.mime ?? 'application/octet-stream').split('/')[1] ?? 'bin'}`);
    await storage().put(key, a.data, a.mime ?? 'application/octet-stream');
  }
  return tenantTx(a.orgId, a.userId, async (q) => {
    const dup = hash ? await q.one<{ id: string; title: string }>(`select id, title from assets where content_hash = $1 limit 1`, [hash]) : null;
    const version = a.parentId ? ((await q.one<{ v: number }>(`select version as v from assets where id = $1`, [a.parentId]))?.v ?? 0) + 1 : 1;
    const row = await q.one<{ id: string }>(
      `insert into assets(org_id, ip_id, project_id, kind, title, description, storage_key, public_url, mime, size_bytes, content_hash, text_content,
                          tags, status, rights, provenance, is_demo, created_by, parent_id, version, embedding)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16::jsonb,$17,$18,$19,$20,$21::vector) returning id`,
      [a.orgId, a.ipId ?? null, a.projectId ?? null, a.kind, a.title.slice(0, 200), a.description ?? null, key, a.publicUrl ?? null, a.mime ?? null,
        a.data?.length ?? null, hash, a.textContent ?? null, a.tags ?? [], a.status ?? 'draft', json(a.rights ?? {}), json(a.provenance), a.isDemo ?? false,
        a.userId, a.parentId ?? null, version, assetEmbedding(a)],
    );
    for (const c of a.characterIds ?? [])
      await q.query(`insert into asset_characters(org_id, asset_id, character_id) values ($1,$2,$3) on conflict do nothing`, [a.orgId, row!.id, c]);
    await audit(q, { orgId: a.orgId, actorId: a.userId, action: `asset.${a.provenance.source ?? 'create'}`, targetType: 'asset', targetId: row!.id, summary: `${a.provenance.source === 'upload' ? 'Uploaded' : 'Created'} “${a.title}”` });
    return { id: row!.id, duplicateOf: dup };
  });
}

/** Read an asset's bytes (private storage, or a bundled demonstration file). */
export async function assetBytes(asset: { storage_key: string | null; public_url: string | null; mime: string | null }) {
  if (asset.storage_key) return { data: await storage().get(asset.storage_key), mime: asset.mime ?? 'application/octet-stream' };
  if (asset.public_url?.startsWith('/demo/')) {
    const p = path.join(process.cwd(), 'public', path.normalize(asset.public_url).replace(/^(\.\.[/\\])+/, ''));
    return { data: await fs.readFile(p), mime: asset.mime ?? 'image/jpeg' };
  }
  return null;
}

/** URL the browser should use to display an asset. */
export const assetSrc = (a: { id: string; storage_key?: string | null; public_url?: string | null }) =>
  a.storage_key ? `/api/files/${a.id}` : a.public_url ?? null;

export async function setAssetStatus(q: Q, orgId: string, userId: string, assetId: string, status: string) {
  await q.query(`update assets set status = $2 where id = $1`, [assetId, status]);
  await audit(q, { orgId, actorId: userId, action: `asset.${status}`, targetType: 'asset', targetId: assetId, summary: `Marked asset ${status.replace('_', ' ')}` });
}

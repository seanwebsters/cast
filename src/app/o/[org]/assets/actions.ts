'use server';
import { revalidatePath } from 'next/cache';
import { json, isUuid } from '@/lib/db';
import { assertCan, getCtx, tx, can } from '@/lib/server/ctx';
import { act, str, strs } from '@/lib/server/action';
import { audit } from '@/lib/audit';
import { createAsset, setAssetStatus } from '@/lib/services/assets';
import { kindFromMime } from '@/lib/storage';
import type { ActionResult } from '@/components/ui-client';

const MAX = 200 * 1024 * 1024;

export async function uploadAssets(org: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'asset.upload');
    const files = fd.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return { ok: false, error: 'Choose at least one file.' };
    const projectId = str(fd, 'project_id') || null;
    if (ctx.role === 'collaborator' && (!projectId || !(ctx.scope.projectIds ?? []).includes(projectId)))
      return { ok: false, error: 'External collaborators must upload into one of their assigned projects.' };
    const ipId = str(fd, 'ip_id') || (await tx(ctx, (q) => q.one(`select ip_id from projects where id = $1`, [projectId])))?.ip_id || (await tx(ctx, (q) => q.one(`select id from ips order by created_at limit 1`)))?.id || null;
    const tags = str(fd, 'tags').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 20);
    const characterIds = strs(fd, 'character_ids').filter(isUuid);
    const rights = { owner: str(fd, 'rights_owner') || ctx.org.name, licence: str(fd, 'rights_licence') || 'Owned', commercialUse: fd.get('rights_commercial') === 'on', territories: ['Worldwide'] };
    const dups: string[] = [];
    for (const f of files) {
      if (f.size > MAX) return { ok: false, error: `${f.name} exceeds 200 MB. Large production files will use resumable uploads (roadmap).` };
      const data = Buffer.from(await f.arrayBuffer());
      const isText = /^text\/|markdown|json/.test(f.type) || /\.(md|txt)$/i.test(f.name);
      const r = await createAsset({
        orgId: ctx.org.id, userId: ctx.user.id, ipId, projectId, kind: isText ? 'document' : kindFromMime(f.type, f.name), title: f.name.replace(/\.[^.]+$/, ''), data, filename: f.name,
        mime: f.type || 'application/octet-stream', textContent: isText ? data.toString('utf8').slice(0, 500000) : null, tags, rights, characterIds, status: 'draft',
        provenance: { source: 'upload', uploadedBy: ctx.user.name, originalFilename: f.name },
      });
      if (r.duplicateOf) dups.push(`${f.name} matches “${r.duplicateOf.title}”`);
    }
    revalidatePath(`/o/${org}/assets`);
    return { ok: true, message: `Uploaded ${files.length} file(s).${dups.length ? ` Possible duplicates: ${dups.join('; ')}.` : ''}` };
  });
}

export async function changeStatus(org: string, assetId: string, status: 'in_review' | 'approved' | 'rejected' | 'archived' | 'draft'): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, status === 'approved' || status === 'rejected' ? 'asset.approve' : 'asset.edit');
    await tx(ctx, async (q) => {
      await setAssetStatus(q, ctx.org.id, ctx.user.id, assetId, status);
      // close any pending asset approval for this asset
      if (status === 'approved' || status === 'rejected')
        await q.query(`update approvals set status = $2, decided_by = $3, decided_at = now() where subject_id = $1 and kind = 'asset' and status = 'pending'`, [assetId, status, ctx.user.id]);
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true };
  });
}

export async function requestReview(org: string, assetId: string): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'asset.upload');
    await tx(ctx, async (q) => {
      const a = await q.one(`select id, title, public_url, storage_key, kind from assets where id = $1`, [assetId]);
      if (!a) throw new Error('Asset not found');
      if (await q.one(`select 1 from approvals where subject_id = $1 and status = 'pending'`, [assetId])) throw new Error('A review is already pending for this asset.');
      await q.query(`update assets set status = 'in_review' where id = $1`, [assetId]);
      await q.query(`insert into approvals(org_id, kind, subject_type, subject_id, title, thumb_url, requested_by, required_role) values ($1,'asset','asset',$2,$3,$4,$5,'creative_director')`, [
        ctx.org.id, assetId, a.title, a.kind === 'image' ? (a.storage_key ? `/api/files/${a.id}` : a.public_url) : null, ctx.user.id,
      ]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'approval.request', targetType: 'asset', targetId: assetId, summary: `Requested creative approval for “${a.title}”` });
    });
    revalidatePath(`/o/${org}`, 'layout');
    return { ok: true, message: 'Sent for creative approval.' };
  });
}

export async function updateAsset(org: string, assetId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'asset.edit');
    const tags = str(fd, 'tags').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 30);
    const rights = { owner: str(fd, 'rights_owner'), licence: str(fd, 'rights_licence'), territories: str(fd, 'rights_territories').split(',').map((s) => s.trim()).filter(Boolean), expires: str(fd, 'rights_expires') || null, commercialUse: fd.get('rights_commercial') === 'on', note: str(fd, 'rights_note') };
    await tx(ctx, async (q) => {
      await q.query(`update assets set title = $2, description = $3, tags = $4, rights = $5::jsonb, project_id = $6 where id = $1`, [assetId, str(fd, 'title') || 'Untitled', str(fd, 'description') || null, tags, json(rights), str(fd, 'project_id') || null]);
      await q.query(`delete from asset_characters where asset_id = $1 and role = 'appears'`, [assetId]);
      for (const c of strs(fd, 'character_ids').filter(isUuid)) await q.query(`insert into asset_characters(org_id, asset_id, character_id) values ($1,$2,$3) on conflict do nothing`, [ctx.org.id, assetId, c]);
      await audit(q, { orgId: ctx.org.id, actorId: ctx.user.id, action: 'asset.update', targetType: 'asset', targetId: assetId, summary: 'Updated asset metadata and rights' });
    });
    revalidatePath(`/o/${org}/assets/${assetId}`);
    return { ok: true, message: 'Saved.' };
  });
}

export async function uploadVersion(org: string, assetId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'asset.upload');
    const f = fd.get('file');
    if (!(f instanceof File) || !f.size) return { ok: false, error: 'Choose a file.' };
    const parent = await tx(ctx, (q) => q.one(`select * from assets where id = $1`, [assetId]));
    if (!parent) return { ok: false, error: 'Asset not found' };
    const chars = await tx(ctx, (q) => q.query<{ character_id: string }>(`select character_id from asset_characters where asset_id = $1`, [assetId]));
    const r = await createAsset({
      orgId: ctx.org.id, userId: ctx.user.id, ipId: parent.ip_id, projectId: parent.project_id, kind: parent.kind, title: parent.title, data: Buffer.from(await f.arrayBuffer()), filename: f.name,
      mime: f.type, tags: parent.tags, rights: parent.rights, characterIds: chars.map((c) => c.character_id), parentId: assetId, status: 'draft',
      provenance: { source: 'upload', uploadedBy: ctx.user.name, versionOf: assetId },
    });
    return { ok: true, redirect: `/o/${org}/assets/${r.id}` };
  });
}

export async function addToCollection(org: string, assetId: string, _: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return act(async () => {
    const ctx = await getCtx(org);
    assertCan(ctx, 'asset.edit');
    let cid = str(fd, 'collection_id');
    const name = str(fd, 'new_collection');
    await tx(ctx, async (q) => {
      if (name) cid = (await q.one(`insert into collections(org_id, name) values ($1,$2) returning id`, [ctx.org.id, name])).id;
      if (!isUuid(cid)) throw new Error('Choose or name a collection.');
      await q.query(`insert into collection_assets(org_id, collection_id, asset_id) values ($1,$2,$3) on conflict do nothing`, [ctx.org.id, cid, assetId]);
    });
    revalidatePath(`/o/${org}/assets`, 'layout');
    return { ok: true, message: 'Added to collection.' };
  });
}

export async function canApprove(org: string) {
  return can(await getCtx(org), 'asset.approve');
}

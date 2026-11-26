/**
 * Private object storage. Keys are always prefixed with the organisation id and
 * objects are only served through /api/files/[assetId], which checks the
 * session, membership and RLS before streaming. Nothing is publicly readable.
 *
 *  - Supabase Storage when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set
 *    (private bucket, service key used server-side only)
 *  - local disk under .data/storage otherwise
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

interface Store {
  kind: string;
  put(key: string, data: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

const localRoot = () => path.join(process.env.CAST_DATA_DIR ?? path.join(process.cwd(), '.data'), 'storage');
const safe = (key: string) => {
  if (!/^[0-9a-f-]{36}\/[A-Za-z0-9._/-]+$/.test(key) || key.includes('..')) throw new Error('Invalid storage key');
  return key;
};

const local: Store = {
  kind: 'local',
  async put(key, data) {
    const p = path.join(localRoot(), safe(key));
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, data);
  },
  get: (key) => fs.readFile(path.join(localRoot(), safe(key))),
  remove: (key) => fs.rm(path.join(localRoot(), safe(key)), { force: true }),
};

function supabase(): Store {
  const url = process.env.SUPABASE_URL!.replace(/\/$/, '');
  const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? 'cast-assets';
  const h = { Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: process.env.SUPABASE_SERVICE_ROLE_KEY! };
  return {
    kind: 'supabase',
    async put(key, data, mime) {
      const r = await fetch(`${url}/storage/v1/object/${bucket}/${safe(key)}`, { method: 'POST', headers: { ...h, 'Content-Type': mime, 'x-upsert': 'true' }, body: new Uint8Array(data) });
      if (!r.ok) throw new Error(`Storage upload failed (${r.status})`);
    },
    async get(key) {
      const r = await fetch(`${url}/storage/v1/object/${bucket}/${safe(key)}`, { headers: h });
      if (!r.ok) throw new Error(`Storage read failed (${r.status})`);
      return Buffer.from(await r.arrayBuffer());
    },
    async remove(key) {
      await fetch(`${url}/storage/v1/object/${bucket}`, { method: 'DELETE', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [safe(key)] }) });
    },
  };
}

export const storage = (): Store => (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? supabase() : local);

export function newKey(orgId: string, filename: string) {
  const ext = (filename.match(/\.([A-Za-z0-9]{1,8})$/)?.[1] ?? 'bin').toLowerCase();
  return `${orgId}/${new Date().toISOString().slice(0, 7)}/${randomUUID()}.${ext}`;
}
export const sha256 = (b: Buffer) => createHash('sha256').update(b).digest('hex');

export function kindFromMime(mime: string, name = ''): 'image' | 'video' | 'audio' | 'document' | 'model3d' | 'file' {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (/\.(glb|gltf|fbx|obj|usdz|blend)$/i.test(name) || mime.startsWith('model/')) return 'model3d';
  if (/pdf|text|markdown|word|document|json/.test(mime) || /\.(md|txt|pdf|docx?)$/i.test(name)) return 'document';
  return 'file';
}

/**
 * Persistent creative intelligence: every approved document, bible section,
 * character profile and uploaded reference is chunked, embedded and stored in
 * pgvector, scoped to organisation and IP. Retrieval is tenant-scoped by RLS.
 */
import { tenantTx, type Q } from '@/lib/db';
import { generate, type GatewayCtx } from '@/lib/ai/gateway';
import { LOCAL_EMBED_MODEL, localEmbed } from '@/lib/ai/local-embed';

export const LIVE_EMBED_REF = 'openai:text-embedding-3-small';

export function chunk(text: string, target = 900): string[] {
  const paras = text.replace(/\r/g, '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const out: string[] = [];
  let cur = '';
  for (const p of paras) {
    if (p.length > target * 1.6) {
      // split long paragraphs on sentence boundaries
      for (const s of p.split(/(?<=[.!?])\s+/)) {
        if ((cur + ' ' + s).length > target && cur) { out.push(cur.trim()); cur = ''; }
        cur += ' ' + s;
      }
      continue;
    }
    if ((cur + '\n\n' + p).length > target && cur) { out.push(cur.trim()); cur = ''; }
    cur += (cur ? '\n\n' : '') + p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const vec = (v: number[]) => `[${v.map((x) => x.toFixed(6)).join(',')}]`;

/** Embed texts with the organisation's configured embedding model, falling back to the local model. */
export async function embed(g: GatewayCtx, texts: string[], modelPref?: string): Promise<{ model: string; vectors: number[][] }> {
  if (modelPref !== LOCAL_EMBED_MODEL) {
    try {
      const r = await generate(g, { capability: 'embedding', input: texts }, { model: LIVE_EMBED_REF, purpose: 'knowledge.index', quiet: true });
      if (r.live && r.embeddings) return { model: 'text-embedding-3-small', vectors: r.embeddings };
    } catch {
      /* fall through to local */
    }
  }
  return { model: LOCAL_EMBED_MODEL, vectors: texts.map(localEmbed) };
}

export interface DocInput {
  ipId: string | null;
  source: 'bible' | 'character' | 'upload' | 'asset' | 'rule' | 'project';
  sourceId?: string | null;
  title: string;
  body: string;
}

/** Store chunks + embeddings for a document (inside an existing transaction). Embeddings must be precomputed. */
export async function writeDoc(q: Q, orgId: string, d: DocInput, chunks: string[], model: string, vectors: number[][]) {
  if (d.sourceId) await q.query(`delete from knowledge_docs where source = $1 and source_id = $2`, [d.source, d.sourceId]);
  const doc = await q.one<{ id: string }>(
    `insert into knowledge_docs(org_id, ip_id, source, source_id, title, body) values ($1,$2,$3,$4,$5,$6) returning id`,
    [orgId, d.ipId, d.source, d.sourceId ?? null, d.title, d.body],
  );
  for (let i = 0; i < chunks.length; i++)
    await q.query(
      `insert into knowledge_chunks(org_id, ip_id, doc_id, ordinal, content, embedding, embedding_model) values ($1,$2,$3,$4,$5,$6::vector,$7)`,
      [orgId, d.ipId, doc!.id, i, chunks[i], vec(vectors[i]), model],
    );
  return doc!.id;
}

/** Chunk, embed (outside any transaction) and store a document. */
export async function indexDoc(g: GatewayCtx, d: DocInput, modelPref?: string) {
  const chunks = chunk(`${d.title}\n\n${d.body}`);
  const { model, vectors } = await embed(g, chunks, modelPref);
  return tenantTx(g.orgId, g.userId, (q) => writeDoc(q, g.orgId, d, chunks, model, vectors));
}

export interface Retrieved {
  id: string;
  docId: string;
  title: string;
  source: string;
  content: string;
  score: number;
  model: string;
}

/** Semantic retrieval over approved knowledge for one IP (or the whole organisation). */
export async function retrieve(g: GatewayCtx, query: string, opts: { ipId?: string | null; k?: number } = {}): Promise<Retrieved[]> {
  const k = opts.k ?? 6;
  const models = await tenantTx(g.orgId, g.userId, (q) =>
    q.query<{ m: string }>(`select distinct embedding_model as m from knowledge_chunks where ($1::uuid is null or ip_id = $1)`, [opts.ipId ?? null]),
  );
  const out: Retrieved[] = [];
  for (const { m } of models) {
    const qv = m === LOCAL_EMBED_MODEL ? localEmbed(query) : (await embed(g, [query])).vectors[0];
    if (qv.length !== 512) continue;
    const rows = await tenantTx(g.orgId, g.userId, (q) =>
      q.query<Retrieved>(
        `select c.id, c.doc_id as "docId", d.title, d.source, c.content, c.embedding_model as model,
                (1 - (c.embedding <=> $1::vector))::float8 as score
           from knowledge_chunks c join knowledge_docs d on d.id = c.doc_id
          where c.embedding_model = $2 and d.approved and ($3::uuid is null or c.ip_id = $3)
          order by c.embedding <=> $1::vector limit $4`,
        [vec(qv), m, opts.ipId ?? null, k],
      ),
    );
    out.push(...rows);
  }
  return out.sort((a, b) => b.score - a.score).slice(0, k);
}

import { tenantTx } from '@/lib/db';
import { chunk, embed, writeDoc } from '@/lib/knowledge';
import type { GatewayCtx } from '@/lib/ai/gateway';
import { LOCAL_EMBED_MODEL } from '@/lib/ai/local-embed';

export const BIBLE_SECTIONS: Record<string, string> = {
  vision: 'Creative vision',
  audience: 'Target audience',
  tone: 'Tone of voice',
  world: 'World-building',
  lore: 'Lore and mythology',
  narrative: 'Narrative rules',
  visual: 'Visual language',
  restrictions: 'Creative restrictions',
  productions: 'Existing productions',
  commercial: 'Commercial strategy',
  rights: 'Rights and ownership',
};

export function characterDoc(c: any) {
  return [
    c.tagline, c.meaning && `Name meaning: ${c.meaning}`, c.biography && `Biography: ${c.biography}`,
    c.personality && `Personality: ${c.personality}`, c.psychology && `Psychology: ${c.psychology}`, c.visual && `Appearance: ${c.visual}`,
    c.voice?.description && `Voice: ${c.voice.description}`,
    Array.isArray(c.relationships) && c.relationships.length && `Relationships: ${c.relationships.map((r: any) => `${r.name} (${r.kind}): ${r.note}`).join('; ')}`,
  ].filter(Boolean).join('\n\n');
}

/** Rebuild every knowledge doc for an IP with the org's configured embedding model. */
export async function reindexIp(orgId: string, ipId: string, userId: string | null) {
  const g: GatewayCtx = { orgId, userId, ipId };
  const data = await tenantTx(orgId, userId, async (q) => ({
    org: await q.one(`select settings from organisations where id = $1`, [orgId]),
    ip: await q.one(`select * from ips where id = $1`, [ipId]),
    chars: await q.query(`select * from characters where ip_id = $1`, [ipId]),
    uploads: await q.query(`select id, title, body, source, source_id from knowledge_docs where ip_id = $1 and source in ('upload','asset','project')`, [ipId]),
  }));
  const ip = data.ip;
  if (!ip) return;
  const pref = data.org?.settings?.embeddingModel === 'live' ? undefined : LOCAL_EMBED_MODEL;
  const docs: { source: any; sourceId: string; title: string; body: string }[] = [
    ...Object.entries(BIBLE_SECTIONS).filter(([k]) => ip.bible?.[k]).map(([k, label]) => ({ source: 'bible', sourceId: ip.id, title: `${ip.name} — ${label}`, body: String(ip.bible[k]), k })),
    ...data.chars.map((c) => ({ source: 'character', sourceId: c.id, title: `${c.name} — character profile`, body: characterDoc(c) })),
    ...data.uploads.map((u) => ({ source: u.source, sourceId: u.source_id ?? u.id, title: u.title, body: u.body })),
  ];
  const prepared: { d: (typeof docs)[number]; chunks: string[]; model: string; vectors: number[][] }[] = [];
  for (const d of docs) {
    const chunks = chunk(`${d.title}\n\n${d.body}`);
    const { model, vectors } = await embed(g, chunks, pref);
    prepared.push({ d, chunks, model, vectors });
  }
  await tenantTx(orgId, userId, async (q) => {
    await q.query(`delete from knowledge_docs where ip_id = $1`, [ipId]);
    for (const p of prepared) await writeDoc(q, orgId, { ipId, source: p.d.source, sourceId: null, title: p.d.title, body: p.d.body }, p.chunks, p.model, p.vectors);
    // restore source ids for later per-source replacement
    for (const p of prepared) await q.query(`update knowledge_docs set source_id = $1 where ip_id = $2 and title = $3 and source = $4`, [p.d.sourceId, ipId, p.d.title, p.d.source]);
  });
}

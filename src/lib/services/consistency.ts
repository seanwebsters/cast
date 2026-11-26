/**
 * Character consistency review: compares a candidate asset against a
 * character's approved references and creative rules using a vision model.
 * When no vision model is connected the review is recorded as "unavailable"
 * rather than fabricated.
 */
import { json, tenantTx } from '@/lib/db';
import { generate, hasLive, parseJson, type GatewayCtx } from '@/lib/ai/gateway';
import { buildContext } from '@/lib/ai/context';
import { audit } from '@/lib/audit';
import { assetBytes } from './assets';

export interface Finding {
  check: string;
  status: 'pass' | 'warn' | 'fail';
  note: string;
}

export async function reviewConsistency(g: GatewayCtx, assetId: string, characterId: string) {
  const data = await tenantTx(g.orgId, g.userId, async (q) => {
    const asset = await q.one(`select id, ip_id, kind, title, storage_key, public_url, mime from assets where id = $1`, [assetId]);
    const character = await q.one(`select id, ip_id, name, visual from characters where id = $1`, [characterId]);
    const refs = await q.query(
      `select a.id, a.storage_key, a.public_url, a.mime from asset_characters ac join assets a on a.id = ac.asset_id
        where ac.character_id = $1 and a.status = 'approved' and a.kind = 'image' and a.id <> $2
        order by (ac.role like 'reference%') desc, a.created_at limit 2`,
      [characterId, assetId],
    );
    return { asset, character, refs };
  });
  const character = data.character;
  if (!data.asset || !character) throw new Error('Asset or character not found');
  if (data.asset.kind !== 'image') throw new Error('Consistency review currently supports image assets');

  const ctx = await buildContext(g, { ipId: data.character.ip_id, module: 'character', characterIds: [characterId], detectCharacters: false });
  const save = async (r: { score: number | null; verdict: string; findings: Finding[]; provider?: string; model?: string }) =>
    tenantTx(g.orgId, g.userId, async (q) => {
      const row = await q.one<{ id: string }>(
        `insert into consistency_reviews(org_id, asset_id, character_id, score, verdict, findings, provider, model, created_by)
         values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9) returning id`,
        [g.orgId, assetId, characterId, r.score, r.verdict, json(r.findings), r.provider ?? null, r.model ?? null, g.userId],
      );
      await audit(q, { orgId: g.orgId, actorId: g.userId, action: 'consistency.review', targetType: 'asset', targetId: assetId, summary: `Consistency review for ${data.character.name}: ${r.verdict}${r.score != null ? ` (${r.score})` : ''}` });
      return row!.id;
    });

  if (!hasLive('vision', g)) {
    const id = await save({ score: null, verdict: 'unavailable', findings: [{ check: 'Vision model', status: 'warn', note: 'No vision-capable model is connected. Connect Anthropic or OpenAI to run automated reviews.' }] });
    return { id, verdict: 'unavailable' as const, score: null, findings: [] as Finding[] };
  }

  const images: { mime: string; data: Buffer }[] = [];
  for (const r of data.refs) {
    const b = await assetBytes(r);
    if (b) images.push(b);
  }
  const cand = await assetBytes(data.asset);
  if (!cand) throw new Error('Candidate asset has no image data');
  images.push(cand);

  const rules = ctx.rules.map((r) => `- [${r.severity}] ${r.rule}`).join('\n');
  const prompt = `You are a meticulous character-consistency supervisor for an animation studio.
${images.length > 1 ? `The first ${images.length - 1} image(s) are APPROVED reference art for the character "${data.character.name}". The LAST image is the CANDIDATE.` : `The image is the CANDIDATE for the character "${data.character.name}". No approved reference image is available, so judge against the written description only.`}
Canonical description: ${data.character.visual}
Creative rules:
${rules}

Assess whether the candidate depicts the character faithfully and obeys every rule. Return JSON:
{"score": 0-100, "verdict": "pass"|"review"|"fail", "findings": [{"check": "short name", "status": "pass"|"warn"|"fail", "note": "one sentence"}]}
Include one finding per rule plus colour palette, silhouette/proportions, facial features and rendering style. Any hard-rule violation means verdict "fail".`;

  const r = await generate({ ...g, ipId: data.character.ip_id }, { capability: 'vision', prompt, images, json: true }, { purpose: 'character.consistency', contextRefs: ctx.refs });
  const parsed = parseJson<{ score: number; verdict: string; findings: Finding[] }>(r.text);
  const verdict = ['pass', 'review', 'fail'].includes(parsed?.verdict ?? '') ? parsed!.verdict : 'review';
  const score = Math.max(0, Math.min(100, Math.round(Number(parsed?.score ?? 50))));
  const findings = Array.isArray(parsed?.findings) ? parsed!.findings.slice(0, 16) : [];
  const id = await save({ score, verdict, findings, provider: r.provider, model: r.model });
  return { id, verdict, score, findings };
}

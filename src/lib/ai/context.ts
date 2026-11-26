/**
 * IP context inheritance.
 *
 * Every generation on CAST is wrapped in the approved creative context of the
 * IP it belongs to: the brand bible essentials, the creative rules that apply
 * to the module and the characters involved, canonical character descriptions,
 * and knowledge retrieved for the request. Tools never assemble prompts
 * themselves; they ask for a context and compose with it, so a rule added in
 * the IP Studio reaches every production tool immediately.
 */
import { tenantTx } from '@/lib/db';
import { retrieve, type Retrieved } from '@/lib/knowledge';
import type { GatewayCtx } from './gateway';

export type Module = 'film' | 'game' | 'social' | 'audio' | 'consumer' | 'character' | 'intelligence' | 'workflow';

export interface Rule {
  id: string;
  kind: string;
  rule: string;
  prompt_hint: string | null;
  negative_hint: string | null;
  severity: 'hard' | 'soft';
  character_id: string | null;
  character_name: string | null;
}
export interface CharacterBrief {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  visual: string | null;
  personality: string | null;
  voice: any;
  cover_url: string | null;
}
export interface IpContext {
  ip: { id: string; name: string; tagline: string | null; logline: string | null; bible: Record<string, string> } | null;
  rules: Rule[];
  characters: CharacterBrief[];
  retrieved: Retrieved[];
  refs: { type: string; id: string; title: string }[];
}

export const normalise = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/** Find characters mentioned by name in free text. */
export function mentioned<T extends { name: string; slug: string }>(text: string, chars: T[]) {
  const t = ` ${normalise(text).replace(/[^a-z0-9]+/g, ' ')} `;
  return chars.filter((c) => {
    const n = normalise(c.name).replace(/[^a-z0-9]+/g, ' ').trim();
    return t.includes(` ${n} `) || t.includes(` ${c.slug.replace(/-/g, ' ')} `) || t.includes(` ${n.replace(/ /g, '')} `);
  });
}

export async function buildContext(
  g: GatewayCtx,
  opts: { ipId: string | null; module: Module; characterIds?: string[]; query?: string; k?: number; detectCharacters?: boolean },
): Promise<IpContext> {
  if (!opts.ipId) return { ip: null, rules: [], characters: [], retrieved: [], refs: [] };
  const base = await tenantTx(g.orgId, g.userId, async (q) => {
    const ip = await q.one(`select id, name, tagline, logline, bible from ips where id = $1`, [opts.ipId]);
    const all = await q.query<CharacterBrief>(
      `select id, name, slug, tagline, visual, personality, voice, cover_url from characters where ip_id = $1 order by name`,
      [opts.ipId],
    );
    return { ip, all };
  });
  if (!base.ip) return { ip: null, rules: [], characters: [], retrieved: [], refs: [] };

  const ids = new Set(opts.characterIds ?? []);
  if (opts.detectCharacters !== false && opts.query) for (const c of mentioned(opts.query, base.all)) ids.add(c.id);
  const characters = base.all.filter((c) => ids.has(c.id));

  const rules = await tenantTx(g.orgId, g.userId, (q) =>
    q.query<Rule>(
      `select r.id, r.kind, r.rule, r.prompt_hint, r.negative_hint, r.severity, r.character_id, c.name as character_name
         from creative_rules r left join characters c on c.id = r.character_id
        where r.ip_id = $1 and r.active
          and (cardinality(r.applies_to) = 0 or $2 = any(r.applies_to))
          and (r.character_id is null or r.character_id = any($3::uuid[]))
        order by r.severity, r.kind`,
      [opts.ipId, opts.module, [...ids]],
    ),
  );

  const retrieved = opts.query ? await retrieve(g, opts.query, { ipId: opts.ipId, k: opts.k ?? 6 }) : [];
  const refs = [
    { type: 'ip', id: base.ip.id, title: `${base.ip.name} brand bible` },
    ...rules.map((r) => ({ type: 'rule', id: r.id, title: r.rule })),
    ...characters.map((c) => ({ type: 'character', id: c.id, title: c.name })),
    ...retrieved.map((r) => ({ type: 'knowledge', id: r.docId, title: r.title })),
  ];
  return { ip: base.ip, rules, characters, retrieved, refs };
}

/** System prompt for language-model work. */
export function systemPrompt(c: IpContext, role: string) {
  if (!c.ip) return role;
  const b = c.ip.bible ?? {};
  const parts = [
    role,
    `You are working on the intellectual property "${c.ip.name}"${c.ip.tagline ? ` — ${c.ip.tagline}` : ''}.`,
    c.ip.logline && `Logline: ${c.ip.logline}`,
    b.vision && `Creative vision: ${b.vision}`,
    b.audience && `Target audience: ${b.audience}`,
    b.tone && `Tone of voice: ${b.tone}`,
    c.rules.length &&
      `Creative rules (hard rules are non-negotiable; never violate them):\n${c.rules.map((r) => `- [${r.severity.toUpperCase()}${r.character_name ? ` · ${r.character_name}` : ''}] ${r.rule}`).join('\n')}`,
    c.characters.length &&
      `Characters in scope:\n${c.characters.map((ch) => `- ${ch.name}: ${ch.tagline ?? ''} Personality: ${ch.personality ?? ''} Appearance: ${ch.visual ?? ''}`).join('\n')}`,
    c.retrieved.length && `Approved reference material (cite by title when you rely on it):\n${c.retrieved.map((r) => `[${r.title}]\n${r.content}`).join('\n\n')}`,
  ];
  return parts.filter(Boolean).join('\n\n');
}

/** Compose an image/video prompt that carries the IP's visual rules and canonical character descriptions. */
export function visualPrompt(c: IpContext, brief: string) {
  const positive = c.rules.filter((r) => r.prompt_hint).map((r) => r.prompt_hint);
  const negative = c.rules.filter((r) => r.negative_hint).map((r) => r.negative_hint);
  return [
    brief.trim(),
    c.characters.length && `Characters (render exactly as described): ${c.characters.map((ch) => `${ch.name}: ${ch.visual}`).join(' | ')}`,
    positive.length && `Style and fidelity: ${positive.join('; ')}`,
    negative.length && `Strictly avoid: ${negative.join('; ')}`,
  ]
    .filter(Boolean)
    .join('\n');
}

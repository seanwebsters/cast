/**
 * Seeds two isolated organisations:
 *  - Calm Studios: the demonstration customer workspace with the Calmlings IP.
 *  - Northwind Pictures: a second tenant used to demonstrate (and test) that
 *    one organisation can never see another's materials.
 * Runs on the owner connection, once, when the database is empty.
 */
import type { Q, TxRunner } from '@/lib/db';
import { hashPassword } from '@/lib/auth/password';
import { chunk } from '@/lib/knowledge';
import { LOCAL_EMBED_MODEL, localEmbed } from '@/lib/ai/local-embed';
import { BIBLE_SECTIONS, characterDoc } from '@/lib/services/knowledge';
import { assetEmbedding } from '@/lib/services/assets';
import type { WfGraph } from '@/lib/workflows/types';
import { ASSETS, CALMLINGS_BIBLE, CALMLINGS_PALETTE, CHARACTER_RULES, CHARACTERS, NORTHWIND, PROJECTS, RULES, SCRIPT_SAMPLE, WORLDS } from './calmlings';

export const DEMO_PASSWORD = process.env.CAST_DEMO_PASSWORD ?? 'cast-demo';

const J = (v: unknown) => JSON.stringify(v);
const JSONB = new Set(['palette', 'relationships', 'findings', 'graph', 'bible', 'voice', 'profile', 'branding', 'settings', 'rights', 'provenance', 'meta', 'scope', 'inputs']);
async function ins(q: Q, table: string, row: Record<string, unknown>): Promise<string> {
  const cols = Object.keys(row);
  const vals = cols.map((c) => (JSONB.has(c) && row[c] != null ? J(row[c]) : row[c]));
  const r = await q.one<{ id: string }>(
    `insert into ${table} (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')}) returning id`,
    vals,
  );
  return r!.id;
}
const ago = (days: number, hours = 0) => new Date(Date.now() - days * 86400000 - hours * 3600000).toISOString();

async function index(q: Q, orgId: string, ipId: string, source: string, sourceId: string | null, title: string, body: string) {
  const docId = await ins(q, 'knowledge_docs', { org_id: orgId, ip_id: ipId, source, source_id: sourceId, title, body });
  const parts = chunk(`${title}\n\n${body}`);
  for (let i = 0; i < parts.length; i++)
    await q.query(`insert into knowledge_chunks(org_id, ip_id, doc_id, ordinal, content, embedding, embedding_model) values ($1,$2,$3,$4,$5,$6::vector,$7)`, [
      orgId, ipId, docId, i, parts[i], `[${localEmbed(parts[i]).map((x) => x.toFixed(6)).join(',')}]`, LOCAL_EMBED_MODEL,
    ]);
}

export const ANIMATED_SHORT_GRAPH: WfGraph = {
  nodes: [
    { id: 'brief', type: 'brief', label: 'Creative brief', x: 40, y: 180, config: {} },
    { id: 'refs', type: 'character_refs', label: 'Character references', x: 40, y: 340, config: {} },
    { id: 'script', type: 'script', label: 'Script', x: 300, y: 180, config: { model: 'auto' } },
    { id: 'board', type: 'storyboard', label: 'Storyboard', x: 560, y: 180, config: { model: 'auto', count: 3 } },
    { id: 'frames', type: 'image', label: 'Key frames', x: 820, y: 260, config: { model: 'auto', count: 3, size: '1536x1024' } },
    { id: 'gate', type: 'approval', label: 'Creative approval', x: 1080, y: 260, config: { requiredRole: 'creative_director' } },
    { id: 'video', type: 'video', label: 'Image to video', x: 1340, y: 180, config: { model: 'auto' } },
    { id: 'vo', type: 'voiceover', label: 'Voiceover', x: 820, y: 60, config: { model: 'auto' } },
    { id: 'sound', type: 'sound', label: 'Sound design', x: 1340, y: 340, config: {} },
    { id: 'export', type: 'export', label: 'Final export', x: 1600, y: 260, config: {} },
  ],
  edges: [
    { from: 'brief', to: 'script' }, { from: 'refs', to: 'frames' }, { from: 'script', to: 'board' }, { from: 'board', to: 'frames' },
    { from: 'script', to: 'vo' }, { from: 'frames', to: 'gate' }, { from: 'gate', to: 'video' }, { from: 'gate', to: 'sound' },
    { from: 'video', to: 'export' }, { from: 'sound', to: 'export' }, { from: 'vo', to: 'export' },
  ],
};

const SOCIAL_GRAPH: WfGraph = {
  nodes: [
    { id: 'brief', type: 'brief', label: 'Campaign brief', x: 40, y: 160, config: {} },
    { id: 'copy', type: 'text', label: 'Post concepts & captions', x: 300, y: 160, config: { model: 'auto', instructions: 'Write 5 short-form post concepts. For each: hook (first 2 seconds), visual, caption for Instagram, caption for TikTok, and a gentle call to action. Include platform formatting notes (9:16, safe zones, length).' } },
    { id: 'visuals', type: 'image', label: 'Hero visual', x: 560, y: 160, config: { model: 'auto', count: 1, size: '1024x1536' } },
    { id: 'gate', type: 'approval', label: 'Brand approval', x: 820, y: 160, config: { requiredRole: 'creative_director' } },
    { id: 'export', type: 'export', label: 'Export pack', x: 1080, y: 160, config: {} },
  ],
  edges: [{ from: 'brief', to: 'copy' }, { from: 'copy', to: 'visuals' }, { from: 'visuals', to: 'gate' }, { from: 'gate', to: 'export' }],
};

const EXPRESSION_GRAPH: WfGraph = {
  nodes: [
    { id: 'brief', type: 'brief', label: 'Character brief', x: 40, y: 160, config: {} },
    { id: 'refs', type: 'character_refs', label: 'Approved references', x: 40, y: 320, config: {} },
    { id: 'sheet', type: 'image', label: 'Expression frames', x: 320, y: 220, config: { model: 'auto', count: 1, size: '1024x1024', instructions: 'Character expression sheet layout on a neutral backdrop.' } },
    { id: 'gate', type: 'approval', label: 'Fidelity review', x: 600, y: 220, config: { requiredRole: 'creative_director' } },
  ],
  edges: [{ from: 'brief', to: 'sheet' }, { from: 'refs', to: 'sheet' }, { from: 'sheet', to: 'gate' }],
};

export async function seedIfEmpty(tx: TxRunner) {
  const exists = await tx((q) => q.one(`select 1 from organisations limit 1`));
  if (exists) return false;
  const pw = await hashPassword(DEMO_PASSWORD);
  await tx(async (q) => {
    // ── Organisation: Calm Studios ───────────────────────────────────────────
    const org = await ins(q, 'organisations', {
      slug: 'calm-studios', name: 'Calm Studios', plan: 'enterprise_trial',
      branding: { accent: '#7C8CFF', wordmark: 'Calm Studios', logoHue: 205 },
      settings: { retentionDays: 365, approvalSpendThresholdCents: 500, dataPolicy: 'no-training-only', embeddingModel: 'local', features: { demoOutputs: true, gameStudio: true, consumerStudio: true }, allowedProviders: [] },
    });
    const people = [
      { email: 'jamie@calmstudios.demo', name: 'Jamie Duarte', title: 'Creative Innovation', role: 'org_admin', dept: 'Innovation', hue: 225 },
      { email: 'priya@calmstudios.demo', name: 'Priya Raman', title: 'Creative Director', role: 'creative_director', dept: 'Animation', hue: 300 },
      { email: 'tom@calmstudios.demo', name: 'Tom Okafor', title: 'Producer, Games', role: 'producer', dept: 'Games', hue: 150 },
      { email: 'lena@calmstudios.demo', name: 'Lena Fischer', title: 'Lead Character Artist', role: 'artist', dept: 'Animation', hue: 30 },
      { email: 'sam@partner-studio.demo', name: 'Sam Rivera', title: 'Licensing partner (external)', role: 'collaborator', dept: 'Consumer Products', hue: 0 },
    ];
    const uid: Record<string, string> = {};
    for (const p of people) {
      uid[p.email.split('@')[0]] = await ins(q, 'users', { email: p.email, name: p.name, title: p.title, password_hash: pw, avatar_hue: p.hue });
    }
    const studio = await ins(q, 'studios', { org_id: org, name: 'Calm Studios Originals', description: 'Original franchises for the Calm ecosystem.' });

    // ── IP: Calmlings ────────────────────────────────────────────────────────
    const ip = await ins(q, 'ips', {
      org_id: org, studio_id: studio, slug: 'calmlings', name: 'Calmlings', status: 'active', cover_url: '/demo/hero-calmlings.jpg',
      tagline: 'A world of calm, curiosity and friendship.',
      logline: 'On a warm little island, small creatures named for the world’s most beautiful untranslatable words teach a newcomer called Blue how to meet every feeling with a gentle practice.',
      bible: CALMLINGS_BIBLE, palette: CALMLINGS_PALETTE,
    });
    const worldId: Record<string, string> = {};
    for (const w of WORLDS) worldId[w.name] = await ins(q, 'worlds', { created_at: ago(130 - WORLDS.indexOf(w)), org_id: org, ip_id: ip, name: w.name, description: w.description, cover_url: w.cover });

    const cid: Record<string, string> = {};
    for (const [i, c] of CHARACTERS.entries()) {
      cid[c.slug] = await ins(q, 'characters', {
        created_at: ago(120 - i), org_id: org, ip_id: ip, world_id: worldId[c.world], slug: c.slug, name: c.name, tagline: c.tagline, meaning: c.meaning, biography: c.biography,
        personality: c.personality, psychology: c.psychology, visual: c.visual, palette: c.palette, voice: c.voice, relationships: c.relationships,
        profile: { ...c.profile, history: [{ date: '2026-03', note: 'Turnaround v1 approved' }, { date: '2026-08', note: 'Fur shading refined for painterly 3D pipeline (v3)' }] },
        cover_url: c.cover,
      });
    }

    for (const r of RULES)
      await ins(q, 'creative_rules', { org_id: org, ip_id: ip, kind: r.kind, rule: r.rule, prompt_hint: r.prompt_hint, negative_hint: r.negative_hint, severity: r.severity, applies_to: (r as any).applies_to ?? [] });
    for (const [slug, rules] of Object.entries(CHARACTER_RULES))
      for (const r of rules)
        await ins(q, 'creative_rules', { org_id: org, ip_id: ip, character_id: cid[slug], kind: 'fidelity', severity: 'hard', rule: r.rule, prompt_hint: r.prompt_hint, negative_hint: r.negative_hint || null, applies_to: [] });

    // ── Projects ─────────────────────────────────────────────────────────────
    const pid: Record<string, string> = {};
    const leads: Record<string, string> = { film: uid.priya, game: uid.tom, consumer: uid.jamie, social: uid.priya, audio: uid.lena };
    for (const [i, p] of PROJECTS.entries())
      pid[p.key] = await ins(q, 'projects', {
        created_at: ago(90 - i * 4), org_id: org, ip_id: ip, name: p.name, module: p.module, format: p.format, status: p.status, progress: p.progress, description: p.description,
        cover_url: p.cover, department: p.department, budget_cents: p.budget, spent_cents: p.spent, due_date: p.due, release_date: p.release,
        lead_id: leads[p.module], character_ids: p.chars.map((s) => cid[s]),
      });
    const tasks: [string, string, string, string][] = [
      ['brighter', 'Lock final edit', 'in_progress', 'priya'], ['brighter', 'Colour grade shots 12–18', 'review', 'lena'], ['brighter', 'Final mix & loudness pass', 'todo', 'tom'], ['brighter', 'Storyboard v4 sign-off', 'done', 'priya'],
      ['garden', 'Core loop playtest #3', 'in_progress', 'tom'], ['garden', 'Breathing mini-game UI', 'todo', 'lena'], ['garden', 'GDD v2 review', 'done', 'tom'],
      ['plush', 'Factory sample review — Blue', 'review', 'sam'], ['plush', 'Weighted variant safety spec', 'in_progress', 'jamie'], ['plush', 'Licensing deck for retail partners', 'todo', 'jamie'],
      ['holiday', 'Cut 12 × 15s edits', 'review', 'lena'], ['holiday', 'Caption localisation (FR, DE, ES)', 'in_progress', 'priya'],
      ['sleep', 'Record narration pick-ups', 'todo', 'lena'], ['sleep', 'Soundscape pass: night sea', 'in_progress', 'tom'],
    ];
    for (const [i, [pk, title, stage, who]] of tasks.entries())
      await ins(q, 'project_tasks', { org_id: org, project_id: pid[pk], title, stage, assignee_id: uid[who], position: i, due_date: PROJECTS.find((p) => p.key === pk)!.due });

    // memberships (after projects so the collaborator can be scoped to plush)
    for (const p of people)
      await q.query(`insert into memberships(org_id, user_id, role, department, scope) values ($1,$2,$3,$4,$5::jsonb)`, [
        org, uid[p.email.split('@')[0]], p.role, p.dept, J(p.role === 'collaborator' ? { projectIds: [pid.plush, pid.packaging] } : {}),
      ]);

    // ── Assets ───────────────────────────────────────────────────────────────
    const demoRights = { owner: 'Calm Studios', licence: 'Internal development only', territories: ['Worldwide'], commercialUse: false, note: 'Demonstration placeholder: replace with approved brand artwork.' };
    const aid: Record<string, string> = {};
    for (const c of CHARACTERS) {
      const id = await ins(q, 'assets', {
        org_id: org, ip_id: ip, kind: 'image', title: `${c.name} — front reference (v3)`, public_url: c.cover, mime: 'image/jpeg', status: 'approved', is_demo: true,
        tags: ['reference', 'turnaround', 'front'], rights: demoRights, created_by: uid.lena, created_at: ago(40),
        provenance: { source: 'demo', provider: 'openai', model: 'gpt-image-1.5', prompt: `Character portrait: ${c.visual}`, note: 'AI-generated demonstration placeholder' },
      });
      await q.query(`insert into asset_characters(org_id, asset_id, character_id, role) values ($1,$2,$3,'reference_front')`, [org, id, cid[c.slug]]);
      aid[`char-${c.slug}`] = id;
    }
    for (const [i, a] of ASSETS.entries()) {
      const id = await ins(q, 'assets', {
        org_id: org, ip_id: ip, project_id: pid[a.project], kind: a.kind, title: a.title, public_url: a.url, mime: 'image/jpeg', status: a.status, is_demo: true,
        tags: a.tags, rights: demoRights, created_by: [uid.lena, uid.priya, uid.tom][i % 3], created_at: ago(i * 1.5, i * 3),
        provenance: { source: 'demo', provider: 'openai', model: a.model, prompt: a.title, note: 'AI-generated demonstration placeholder', inheritedRules: RULES.filter((r) => r.severity === 'hard').map((r) => ({ rule: r.rule, severity: r.severity })) },
      });
      for (const s of a.chars) await q.query(`insert into asset_characters(org_id, asset_id, character_id) values ($1,$2,$3)`, [org, id, cid[s]]);
      aid[a.url] = id;
    }
    const scriptId = await ins(q, 'assets', {
      org_id: org, ip_id: ip, project_id: pid.brighter, kind: 'text', title: '“A Brighter Day” — script draft 4', text_content: SCRIPT_SAMPLE, mime: 'text/markdown',
      status: 'approved', is_demo: true, tags: ['script'], created_by: uid.priya, created_at: ago(6), rights: demoRights,
      provenance: { source: 'demo', note: 'Demonstration script written for the CAST seed workspace' },
    });
    for (const s of ['blue', 'apricus', 'misogi', 'mangata', 'kintsugi', 'wabi-sabi']) await q.query(`insert into asset_characters(org_id, asset_id, character_id) values ($1,$2,$3)`, [org, scriptId, cid[s]]);
    const coll = await ins(q, 'collections', { org_id: org, name: 'Launch key art', description: 'Approved hero imagery for the Calmlings launch.' });
    for (const k of ['/demo/hero-calmlings.jpg', '/demo/env-island.jpg', '/demo/scene-sunset-road.jpg']) await q.query(`insert into collection_assets(org_id, collection_id, asset_id) values ($1,$2,$3)`, [org, coll, aid[k]]);

    await ins(q, 'consistency_reviews', {
      org_id: org, asset_id: aid['/demo/product-plush-blue.jpg'], character_id: cid.blue, score: 91, verdict: 'pass', is_demo: true, provider: 'demo', model: 'seeded example', created_by: uid.lena,
      findings: [{ check: 'No tails', status: 'pass', note: 'No tail visible.' }, { check: 'Colour palette', status: 'pass', note: 'Sky blue body and cream belly match the reference.' }, { check: 'Proportions', status: 'warn', note: 'Ears slightly larger than turnaround; acceptable for plush.' }],
    });

    // ── Approvals ────────────────────────────────────────────────────────────
    const appr = [
      { kind: 'asset', id: aid['/demo/env-garden.jpg'], title: 'Game key art (v3)', thumb: '/demo/env-garden.jpg', who: uid.tom, role: 'creative_director', status: 'approved', decided: uid.priya },
      { kind: 'asset', id: aid['/demo/product-plush-blue.jpg'], title: 'Plush design — Blue (final)', thumb: '/demo/product-plush-blue.jpg', who: uid.sam, role: 'creative_director', status: 'approved', decided: uid.priya },
      { kind: 'publish', id: aid['/demo/scene-holiday.jpg'], title: 'Holiday campaign — social cut', thumb: '/demo/scene-holiday.jpg', who: uid.lena, role: 'creative_director', status: 'pending' },
      { kind: 'asset', id: aid['/demo/env-garden.jpg'], title: 'Garden Grove — environment pass', thumb: '/demo/env-garden.jpg', who: uid.tom, role: 'creative_director', status: 'pending' },
      { kind: 'asset', id: aid['/demo/product-plush-blue.jpg'], title: 'Plush factory sample — Blue', thumb: '/demo/product-plush-blue.jpg', who: uid.sam, role: 'creative_director', status: 'pending' },
      { kind: 'spend', id: pid.brighter, title: 'Video generation budget: “A Brighter Day” shots 19–24', thumb: '/demo/hero-calmlings.jpg', who: uid.priya, role: 'org_admin', status: 'pending', detail: 'Estimated $420 on a premium image-to-video provider (once connected).' },
      { kind: 'irreversible', id: pid.packaging, title: 'Release packaging dieline to manufacturer', thumb: '/demo/product-packaging.jpg', who: uid.jamie, role: 'creative_director', status: 'pending', detail: 'Sending final dielines to the factory cannot be undone.' },
    ];
    for (const [i, a] of appr.entries())
      await ins(q, 'approvals', {
        org_id: org, kind: a.kind, subject_type: a.kind === 'spend' || a.kind === 'irreversible' ? 'project' : 'asset', subject_id: a.id, title: a.title, thumb_url: a.thumb,
        detail: (a as any).detail ?? null, requested_by: a.who, required_role: a.role, status: a.status, decided_by: (a as any).decided ?? null,
        decided_at: a.status !== 'pending' ? ago(1, i) : null, created_at: ago(2, i * 2),
      });

    // ── Workflows ────────────────────────────────────────────────────────────
    await ins(q, 'workflows', { org_id: org, ip_id: ip, name: 'Animated short pipeline', description: 'Brief → script → storyboard → key frames → approval → video → sound → export.', graph: ANIMATED_SHORT_GRAPH, is_template: true, created_by: uid.priya });
    await ins(q, 'workflows', { org_id: org, ip_id: ip, name: 'Social campaign pack', description: 'Concepts and captions per platform, hero visual and brand approval.', graph: SOCIAL_GRAPH, is_template: true, created_by: uid.priya });
    await ins(q, 'workflows', { org_id: org, ip_id: ip, name: 'Character expression sheet', description: 'On-model expression frames from approved references, with a fidelity gate.', graph: EXPRESSION_GRAPH, is_template: true, created_by: uid.lena });

    // ── Budgets ──────────────────────────────────────────────────────────────
    for (const [dept, cents, hard] of [['Animation', 200000, false], ['Games', 150000, false], ['Social', 80000, false], ['Consumer Products', 100000, true], ['Audio', 60000, false], ['Innovation', 120000, false]] as const)
      await ins(q, 'budgets', { org_id: org, department: dept, monthly_limit_cents: cents, hard_stop: hard });

    // ── Demonstration usage history (live = false; labelled in the UI) ───────
    const mix = [
      ['openai', 'gpt-image-1.5', 'image', 'Animation', 5], ['anthropic', 'claude-sonnet-5-5', 'text', 'Animation', 2.1], ['openai', 'gpt-image-1.5', 'image', 'Social', 5],
      ['openai', 'gpt-4o-mini-tts', 'audio.tts', 'Audio', 1.8], ['anthropic', 'claude-sonnet-5-5', 'text', 'Games', 3.4], ['openai', 'gpt-image-1.5', 'image', 'Consumer Products', 5],
      ['openai', 'gpt-5.4-mini', 'vision', 'Animation', 0.6],
    ] as const;
    for (let day = 0; day < 30; day++) {
      const n = 4 + ((day * 7) % 9);
      for (let k = 0; k < n; k++) {
        const [prov, model, cap, dept, cost] = mix[(day + k) % mix.length];
        await q.query(
          `insert into generations(org_id, ip_id, user_id, department, provider, model, capability, purpose, prompt, status, live, cost_cents, latency_ms, created_at)
           values ($1,$2,$3,$4,$5,$6,$7,'seed.demo','Demonstration usage record','succeeded',false,$8,$9,$10)`,
          [org, ip, [uid.priya, uid.lena, uid.tom, uid.jamie][k % 4], dept, prov, model, cap, cost * (0.8 + ((k * 13) % 5) / 10), 1800 + ((k * 977) % 9000), ago(day, k)],
        );
      }
    }

    // ── Team activity ────────────────────────────────────────────────────────
    const acts: [string, string, string, number][] = [
      ['priya', 'approval.approved', 'Approved “Game key art (v3)”', 0.05], ['lena', 'asset.generated', 'Generated 4 expression frames for Kintsugi', 0.2],
      ['tom', 'project.update', 'Moved “Garden Grove” to 60%', 0.6], ['sam', 'asset.upload', 'Uploaded plush factory sample photos', 1.1],
      ['priya', 'workflow.launch', 'Launched “Animated short pipeline” for shots 12–18', 1.4], ['jamie', 'rule.create', 'Added creative rule: “Calmlings never have tails.”', 3],
      ['lena', 'consistency.review', 'Consistency review for Blue plush: pass (91)', 2.2],
    ];
    for (const [who, action, summary, days] of acts)
      await q.query(`insert into audit_log(org_id, actor_id, action, summary, created_at) values ($1,$2,$3,$4,$5)`, [org, uid[who], action, summary, ago(days)]);

    // ── Knowledge index (local embeddings; re-index with a live model from IP Studio) ──
    for (const [k, label] of Object.entries(BIBLE_SECTIONS)) if ((CALMLINGS_BIBLE as any)[k]) await index(q, org, ip, 'bible', ip, `Calmlings — ${label}`, (CALMLINGS_BIBLE as any)[k]);
    for (const c of CHARACTERS) await index(q, org, ip, 'character', cid[c.slug], `${c.name} — character profile`, characterDoc(c));
    for (const w of WORLDS) await index(q, org, ip, 'bible', worldId[w.name], `${w.name} — world`, w.description);
    await index(q, org, ip, 'asset', scriptId, '“A Brighter Day” — script draft 4', SCRIPT_SAMPLE);

    // asset embeddings for semantic library search
    for (const a of await q.query(`select id, title, description, tags, provenance, text_content from assets where org_id = $1`, [org]))
      await q.query(`update assets set embedding = $2::vector where id = $1`, [a.id, assetEmbedding({ title: a.title, description: a.description, tags: a.tags, provenance: a.provenance, textContent: a.text_content })]);

    // ── Second tenant: Northwind Pictures (isolation) ────────────────────────
    const nw = await ins(q, 'organisations', { slug: NORTHWIND.slug, name: NORTHWIND.name, plan: 'enterprise', branding: { accent: '#E0A45B', wordmark: 'Northwind' }, settings: { features: { demoOutputs: true } } });
    const ada = await ins(q, 'users', { email: 'ada@northwind.demo', name: 'Ada Lindqvist', title: 'Head of Development', password_hash: pw, avatar_hue: 35 });
    await q.query(`insert into memberships(org_id, user_id, role, department) values ($1,$2,'org_admin','Development')`, [nw, ada]);
    const nwIp = await ins(q, 'ips', { org_id: nw, slug: NORTHWIND.ip.slug, name: NORTHWIND.ip.name, tagline: NORTHWIND.ip.tagline, logline: NORTHWIND.ip.logline, status: 'development', bible: { vision: NORTHWIND.secret } });
    await ins(q, 'characters', { org_id: nw, ip_id: nwIp, slug: 'harbour-keeper', name: 'The Harbour Keeper', tagline: 'Keeps the last lantern lit.', visual: 'tall figure in oilskins holding a brass lantern' });
    await ins(q, 'projects', { org_id: nw, ip_id: nwIp, name: 'Lanternfolk S2 — writers’ room', module: 'film', status: 'development', progress: 20, department: 'Development' });
    await index(q, nw, nwIp, 'bible', nwIp, 'Lanternfolk — Creative vision', NORTHWIND.secret);
  });
  return true;
}

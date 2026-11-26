# CAST

**The operating system for imagination.**

CAST is a multi-tenant platform for creating, developing, producing and selling intellectual property. Each IP gets a persistent layer of creative intelligence: its brand bible, creative rules, worlds, characters and indexed reference material. Every production tool on the platform inherits that layer. Film & animation, games, social, audio & story and consumer products all run on that same IP knowledge, linked by a visual workflow engine, a provider-agnostic AI gateway, a digital asset library with full provenance, and enterprise governance.

Calm Studios is the first customer workspace, with **Calmlings** as its demonstration IP. CAST itself is not tied to Calm: every organisation is an isolated tenant.

---

## Quick start (zero configuration)

```bash
npm install
npm run dev
```

Open http://localhost:3000 and sign in with a demonstration account (password `cast-demo`):

| Account | Role | What to try |
|---|---|---|
| `jamie@calmstudios.demo` | Organisation admin | Everything, including Organisation, Team, Budgets and Governance |
| `priya@calmstudios.demo` | Creative director | Approvals, creative rules, workflows |
| `tom@calmstudios.demo` | Producer | Projects, spend approvals, workflows |
| `lena@calmstudios.demo` | Artist | Generation tools; no approvals, no admin |
| `sam@partner-studio.demo` | External collaborator | Only the plush and packaging projects and their assets |
| `ada@northwind.demo` | Admin of **Northwind Pictures** | A second tenant; Calm Studios data is invisible |

With no `DATABASE_URL` set, CAST uses an **embedded Postgres (PGlite + pgvector)** in `.data/`. It runs the same schema, migrations and row-level security as production, and seeds itself on first boot. `npm run db:reset` starts over.

### Turning on live AI

Add keys to `.env.local` (see `.env.example`):

```bash
ANTHROPIC_API_KEY=...   # language and vision (Claude)
OPENAI_API_KEY=...      # language, vision, images, voice, embeddings
```

With no keys set, the AI Gateway reports providers as **Not connected**. Generations either fail with a clear message or, where the organisation allows it, return outputs clearly labelled as **demonstration** placeholders. CAST never presents a placeholder as a live generation.

---

## What's in this build

| Area | Status |
|---|---|
| Authentication, sessions, organisation workspaces, workspace switcher | ✅ Built-in credentials (scrypt); optional Supabase Auth verification |
| Multi-tenant isolation | ✅ Postgres RLS on every tenant table plus application-layer membership checks; tested |
| Command Centre | ✅ KPIs, IP portfolio, pipeline, assets, releases, approvals, AI activity, expenditure, team activity, suggested opportunities, ⌘K command bar |
| IP Studio | ✅ Brand bible (11 sections), creative rules (hard/soft, per module, per character), worlds, knowledge ingestion and indexing, retrieval tester, commercial and rights |
| Character Studio | ✅ Profiles, relationships, voice profile with live voice samples, references (front/side/rear, expressions, poses, 3D), appearance history, approved/rejected assets |
| Character tools | ✅ Concept art, expression sheets, turnarounds, poses, environments, animation prompts; inherited rules shown alongside |
| Consistency review | ✅ Vision-model comparison against approved references and rules; recorded as unavailable when no vision model is connected |
| Asset library | ✅ Uploads (private storage), keyword and semantic search, filters, collections, tags, versions, character/project links, approvals, usage rights, provenance, duplicate detection, download |
| AI assistant | ✅ CAST Intelligence: retrieval, planning, launchable workflows, project creation, batch consistency review, history |
| Generation workflow | ✅ Visual node editor, per-stage model selection, templates, batch image stages, approval gates, regeneration, cancellation, cost estimates and spend sign-off, background jobs |
| Projects and approvals | ✅ Board/list views, tasks, budgets, release requests, approval queue with role thresholds and separation of duties |
| Usage and costs | ✅ Generation ledger, spend by department/model/project, budgets with hard stops, retention |
| Production Studio | ✅ Five modules sharing one context-inheriting generator; tools that need unconnected providers are marked **Planned** |
| Organisation admin | ✅ Workspace and branding, subscription configuration, governance (provider allow-list, data policy, embeddings, thresholds, retention), security posture, audit log |

Image-to-video, sound/music, editing timelines, playable prototypes, playtesting and social performance tracking appear in the UI as **Planned**, each with a note on what it needs. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): system design, data model, isolation, AI gateway, workflow engine, decisions and trade-offs
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): Supabase, Vercel and the worker service; environment variables
- [docs/ROADMAP.md](docs/ROADMAP.md): what's next, in priority order

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server (local mode is self-contained) |
| `npm run build` / `npm start` | Production build and server |
| `npm run worker` | Background job worker (production) |
| `npm run db:migrate` | Apply `db/migrations/*.sql` to `DATABASE_URL` |
| `npm run db:seed` | Seed the demonstration workspaces (only if the database is empty) |
| `npm run db:reset` | Delete local data (local mode only) |
| `npm test` | Isolation, auth, retrieval, gateway, workflow and planner tests |
| `npm run typecheck` | TypeScript |

## A note on the demonstration content

The Calmlings artwork under `public/demo/` is **AI-generated placeholder art**, made to the character descriptions. It is labelled "Demo" everywhere it appears, and its rights records say it is not cleared for commercial use. Upload authentic brand materials to replace it. The usage history in the seeded workspace is demonstration data too, and it is labelled that way in the UI.

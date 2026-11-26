# CAST architecture

## 1. Layers

```
┌──────────────────────────────────────────────────────────────────────────┐
│  Presentation      Next.js App Router (React server components + small    │
│                    client islands). src/app, src/components               │
├──────────────────────────────────────────────────────────────────────────┤
│  Application       Server actions per area (src/app/o/[org]/**/actions)   │
│                    → request context, RBAC, validation, audit             │
│                    src/lib/server (ctx, session, action wrapper)          │
├──────────────────────────────────────────────────────────────────────────┤
│  Domain services   src/lib/services: assets, generate, consistency,       │
│                    intelligence, knowledge                                │
│                    src/lib/workflows: DAG engine                          │
├──────────────────────────────────────────────────────────────────────────┤
│  AI orchestration  src/lib/ai: gateway, provider adapters, context        │
│                    inheritance, embeddings                                │
├──────────────────────────────────────────────────────────────────────────┤
│  Data & storage    src/lib/db (Postgres via `postgres` or PGlite), RLS,   │
│                    pgvector; src/lib/storage (Supabase Storage / disk);   │
│                    src/lib/jobs (Postgres queue)                          │
└──────────────────────────────────────────────────────────────────────────┘
        worker/index.ts: same domain code, consuming the job queue
```

Product code never touches a provider SDK, a storage SDK or a raw database connection directly. Those sit behind the gateway, the storage interface, `tenantTx` and `systemTx`.

## 2. Domain hierarchy

`organisation → studio → ip → world → character → project → asset`

Every table below `organisations` carries `org_id`. The full schema lives in `db/migrations/0001_foundation.sql`. Key tables:

| Table | Purpose |
|---|---|
| `organisations`, `memberships`, `users`, `sessions`, `invitations` | Tenancy and identity. Users are global identities; memberships give a role per organisation |
| `ips` (with `bible` jsonb and `palette`), `worlds`, `characters`, `creative_rules` | The creative intelligence layer |
| `knowledge_docs`, `knowledge_chunks` (`vector(512)`, `embedding_model`) | Indexed, retrievable approved knowledge |
| `projects`, `project_tasks` | Production management |
| `assets`, `asset_characters`, `collections`, `consistency_reviews` | Digital asset management with provenance (`provenance` jsonb), rights (`rights` jsonb), versions (`parent_id`), duplicates (`content_hash`) and semantic search (`embedding`) |
| `approvals` | Human-in-the-loop decisions: asset, publish, spend, workflow gate, irreversible |
| `workflows`, `workflow_runs` (graph snapshot), `workflow_steps` | The workflow engine |
| `jobs` | Postgres job queue |
| `generations`, `budgets` | AI gateway ledger and cost control |
| `conversations`, `messages` | CAST Intelligence history (plans stored as JSON) |
| `audit_log` | Append-only activity and governance trail |

## 3. Tenant isolation

Isolation is enforced twice.

1. **Application layer.** `getCtx(orgSlug)` resolves the session and the caller's membership of the organisation named in the URL. A non-member gets a 404, so the existence of other workspaces is never revealed. Every mutation calls `assertCan(ctx, permission)`. External collaborators are additionally scoped to `memberships.scope.projectIds`.
2. **Database layer.** All tenant queries run through `tenantTx(orgId, …)`. That opens a transaction, runs `SET LOCAL ROLE cast_app` and sets `app.org_id`. Every tenant table has a policy `org_id = cast_current_org()`. `cast_app` is not the table owner and has no `BYPASSRLS`, so even a query that forgets its `WHERE org_id = …` cannot read, update or insert another tenant's rows. With no tenant set, it sees nothing. `audit_log` is append-only for `cast_app`, and `users` exposes only colleagues' directory columns, never credentials.

`systemTx` (the owner connection) is used only for authentication, migrations, seeding and claiming jobs. `tests/isolation.test.ts` exercises all of this against the real schema.

On Supabase, migration `0003` also revokes the `anon` and `authenticated` grants, so the auto-generated REST API cannot reach CAST tables.

## 4. Persistent creative intelligence and context inheritance

`src/lib/ai/context.ts` is the single place prompts get their context. `buildContext(ipId, module, characterIds, query)` returns:

- the IP's bible essentials (vision, audience, tone, narrative);
- **creative rules** filtered by module (`applies_to`) and by the characters in scope (character-specific rules apply only when that character is involved);
- canonical character descriptions (`characters.visual`), injected verbatim into visual prompts;
- knowledge retrieved by vector similarity for the request;
- `refs`, recorded in each asset's provenance and in the ledger.

`systemPrompt()` and `visualPrompt()` compose with that context. Tools never assemble prompts on their own. So a rule added in the IP Studio, such as *Calmlings never have tails*, reaches the Character Studio, every Production module, every workflow stage and CAST Intelligence straight away. The full prompt is stored on every generated asset.

**Embeddings.** Chunks record their `embedding_model`, and retrieval embeds the query once per model present, so embedding spaces are never mixed. Organisations choose between `cast-local-hash-512`, a feature-hashed lexical model that works offline so no text leaves CAST, and a live neural model (OpenAI `text-embedding-3-small` at 512 dimensions). The choice is made in Governance; re-indexing runs as a background job.

## 5. AI Model Gateway

`src/lib/ai/gateway.ts`. Every model call goes through `generate(ctx, request, options)`:

1. **Capability matching and model selection.** The model is either an explicit `provider:model` reference or the policy default for the capability, falling back to any live provider that is allowed.
2. **Organisation provider restrictions.** `settings.allowedProviders` is applied.
3. **Budget checks.** A department budget with a hard stop blocks the call.
4. **Rate limiting.** A token bucket per organisation and provider.
5. **Timeouts and retries.** Retryable failures (429, 5xx, network) get two retries with exponential backoff.
6. **Ledger.** `generations` records provider, model, purpose, prompt, context refs, units, estimated cost, latency, the live flag, the outcome and the output asset.

**Adapters** (`src/lib/ai/providers`) implement `ProviderAdapter`, with `capabilities`, `models` with estimated prices, `dataPolicy`, `envKeys`, `configured()` and `run()`. Anthropic and OpenAI are implemented. Google, Runway, Kling, Seedance, ElevenLabs, fal.ai, Replicate, 3D providers and custom endpoints are registered as **planned** adapters: they are visible in the catalogue but can never be selected. Adding a provider means writing one adapter file and registering it.

**Honesty guarantee.** With no live provider, `generate` throws `NoProviderError` and records a `blocked` ledger row. A demonstration output is only returned when the caller passes `allowDemo` and the organisation permits demo outputs. Such outputs carry `live=false` through the asset, the step and the ledger, and the UI labels them.

Keys are read from server environment variables inside adapters. No `NEXT_PUBLIC_` variable holds a secret.

## 6. Workflow engine

`src/lib/workflows`. A workflow is a DAG of typed stages: brief, language step, script, storyboard, character references, image, video, voiceover, sound, approval, export.

- **Launch** validates the graph (missing nodes, unknown types, cycles) and estimates cost per stage from the selected model's price. If the estimate exceeds the organisation's sign-off threshold, it creates a *spend* approval and waits. It snapshots the graph into `workflow_runs.graph`, so later edits never change a running job, and creates one `workflow_steps` row per node.
- **Advance** (a job) queues every pending step whose parents are completed or skipped and settles the run status.
- **Step** (a job) gathers ancestor outputs, executes through the domain services (which inherit IP context and record provenance), stores output, assets, cost, provider and live flag, then advances.
- **Approval gates** create an approval and pause. The decision completes or rejects the step and approves or rejects its assets.
- **Video and sound stages** are skipped with an explicit reason when no provider is connected, rather than faking output.
- **Regenerate** resets a step and all of its descendants. **Cancel** stops the run and withdraws its pending approvals.

**Jobs** (`src/lib/jobs`) live in a Postgres queue and are claimed with `FOR UPDATE SKIP LOCKED`. Retries use exponential backoff, and stale locks are recovered after 15 minutes. In local mode an in-process runner drains the queue. In production, `npm run worker` runs as one or more separate services.

## 7. Assets and storage

Uploads are stored under `{orgId}/{yyyy-mm}/{uuid}.{ext}`, either in a private Supabase Storage bucket (service key, server only) or on local disk. Files are served only by `/api/files/[id]`. That route resolves the asset through a tenant transaction for each of the user's memberships and applies the collaborator scope. Responses carry `nosniff` and a restrictive CSP. Bundled demonstration art is public static content.

Every asset records **provenance**: source, uploader or provider/model, live flag, brief, full prompt, inherited rules, references, workflow run and step, and generation id. It also records **rights**: owner, licence, territories, expiry and commercial clearance. **Duplicates** are detected by SHA-256 at upload. **Versions** chain through `parent_id`. **Semantic search** uses a pgvector embedding of the title, description, tags, prompt and text.

## 8. Governance

The platform has six roles, with the full matrix in `src/lib/auth/rbac.ts`: organisation admin, creative director, producer, artist, external collaborator and viewer. Approvals have a required role, and nobody except an organisation admin can approve their own request (separation of duties). Releasing a project or publishing goes through a *publish* approval, and irreversible actions such as sending dielines to a manufacturer go through an *irreversible* approval. The other controls are budgets with hard stops, a provider allow-list, a data-policy setting, retention of prompt history (redacted by a maintenance job) and an append-only audit log.

## 9. Decisions and trade-offs

| Decision | Why | Trade-off |
|---|---|---|
| Raw SQL behind a 40-line driver interface, not an ORM | RLS, `SET LOCAL ROLE`, pgvector and `SKIP LOCKED` are first-class; one dialect for PGlite and Supabase | Less compile-time typing of rows; callers use `q.query<T>()` |
| PGlite for local mode | The real Postgres schema, RLS and pgvector with zero setup, so demos and tests exercise production isolation | Single-process; not for serverless production (DATABASE_URL is required there) |
| Own sessions, with Supabase Auth as an optional credential verifier | Works in every deployment; keeps tenancy and RBAC in one place | Supabase magic links and OAuth are not wired yet (roadmap: SSO) |
| Server actions instead of a public REST API | Less surface area; every mutation goes through `act()`, `assertCan()` and `audit()` | A documented external API is on the roadmap for integrations |
| Postgres job queue instead of Redis/SQS | One stateful dependency; transactional enqueue with domain writes | Throughput ceiling far above current needs; can be swapped later |
| In-memory rate limiter | Simple, per instance | Not global across instances; move to Postgres or Redis when scaling horizontally |
| Hand-built UI primitives (shadcn-style, Tailwind tokens) | Full control of the design language; few dependencies | No Radix accessibility primitives yet for complex widgets |
| Costs as estimated list prices | Budgeting before provider invoices arrive | Must be reconciled with provider billing (roadmap) |

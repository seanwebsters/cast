# Deploying CAST

The recommended production topology:

```
Vercel (Next.js web app) ──► Supabase Postgres (+pgvector, RLS) ◄── Worker service (Railway/Fly/Render/ECS)
          │                          ▲
          └────► Supabase Storage (private bucket) ◄────┘
```

## 1. Supabase

1. Create a project. In **Database → Extensions**, enable `vector`.
2. In **Storage**, create a **private** bucket named `cast-assets`. Do not make it public: CAST streams files through authenticated routes.
3. Note these values:
   - the connection string from **Connect → Transaction pooler** (port 6543), used as `DATABASE_URL` for the web app;
   - the direct or session connection string, used for migrations and optionally the worker;
   - the project URL, `anon` key and `service_role` key.
4. Apply the schema:
   ```bash
   DATABASE_URL="postgresql://…:5432/postgres" npm run db:migrate
   ```
   The migrations create the `cast_app` role, enable RLS on every tenant table, and revoke Supabase's `anon` and `authenticated` grants on CAST tables.
5. Optional: seed the demonstration workspaces into a staging project:
   ```bash
   DATABASE_URL=… npm run db:seed
   ```
   **Don't** seed production. Create the first organisation and admin with SQL, or with a seed you adapt from `src/lib/seed`.

## 2. Web app on Vercel

- Framework preset: Next.js. Root directory: the repository root.
- Set these environment variables (Production and Preview):

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | ✅ | Supabase transaction pooler URL. Without it the app falls back to the embedded database, which doesn't persist on serverless |
| `CAST_DEMO_MODE` | ✅ | Set `0` in production to hide demonstration accounts |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | ✅ for uploads | Private Storage. Server only |
| `SUPABASE_STORAGE_BUCKET` | | Default `cast-assets` |
| `CAST_AUTH_PROVIDER=supabase`, `SUPABASE_ANON_KEY` | | Verify passwords with Supabase Auth instead of CAST credentials. Users must still be members of a CAST workspace |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` | | Live AI providers. Without them the gateway reports "Not connected" |
| `CAST_DEFAULT_TEXT_MODEL`, `CAST_DEFAULT_IMAGE_MODEL` | | e.g. `anthropic:claude-sonnet-5-5` |
| `CAST_RATE_LIMIT_RPM` | | Per org × provider, per instance (default 60) |

- **Function duration.** Character Studio and Production Studio generations run synchronously in server actions and can take 20–60 s. Use a plan that allows ≥ 60 s function duration, or route these through the worker (roadmap: move all generations to jobs).
- Workflow stages always run in the worker when `DATABASE_URL` is set.

## 3. Worker service

Run the worker anywhere that runs Node 20+ long-lived processes:

```bash
npm ci
DATABASE_URL=… OPENAI_API_KEY=… ANTHROPIC_API_KEY=… SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npm run worker
```

- It uses the same environment variables as the web app (apart from the demo and auth settings).
- Scale it horizontally: jobs are claimed with `FOR UPDATE SKIP LOCKED`. `CAST_WORKER_CONCURRENCY` (default 4) controls parallelism per process.
- It shuts down gracefully on SIGTERM and schedules daily retention maintenance per organisation.
- A `Dockerfile` is included and runs the web app by default. For the worker, override the command with `npm run worker`.

## 4. Single-server deployment

For a pilot on one machine (Docker, a VM, Railway):

```bash
npm ci && npm run build
DATABASE_URL=… CAST_INLINE_WORKER=1 npm start
```

`CAST_INLINE_WORKER=1` runs jobs inside the web process.

## 5. Local development

```bash
npm install
npm run dev        # embedded Postgres in .data/, seeded automatically
npm test
```

If your network requires an HTTPS proxy, start Node with `NODE_USE_ENV_PROXY=1` (Node ≥ 22.21) so that `fetch` uses `HTTPS_PROXY`.

## 6. Security checklist before go-live

- [ ] `CAST_DEMO_MODE=0`; no demonstration organisations in the production database
- [ ] Storage bucket is private; the service role key is set only on the server and the worker
- [ ] Migrations applied, including `0003_supabase_hardening.sql`
- [ ] Provider allow-list and data policy configured per organisation (Organisation → Governance)
- [ ] Budgets with hard stops configured for each department
- [ ] HTTPS enforced (Vercel does this by default); cookies are `Secure` in production
- [ ] Backups and point-in-time recovery enabled in Supabase
- [ ] Review the provider data policies in the AI Gateway against your contracts

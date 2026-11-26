-- CAST foundation schema
-- ---------------------------------------------------------------------------
-- Hierarchy: organisation → studio → ip → world → character → project → asset
--
-- Tenant isolation is enforced twice:
--   1. Application layer: every query runs through withTenant(), which scopes
--      by org_id and checks the caller's membership and role.
--   2. Database layer: every tenant table has ROW LEVEL SECURITY with a policy
--      bound to current_setting('app.org_id'). Tenant queries run as the
--      NOLOGIN role cast_app (not the table owner, no BYPASSRLS), so a bug in
--      application code cannot read another organisation's rows. Only the
--      owner connection (migrations, authentication, the job claimer) bypasses.
-- Global identity tables (users, sessions) are only reachable from the
-- system connection used by authentication.
-- ---------------------------------------------------------------------------

create extension if not exists vector;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'cast_app') then
    create role cast_app nologin;
  end if;
end $$;
grant cast_app to current_user;
grant usage on schema public to cast_app;

create or replace function cast_current_org() returns uuid
language sql stable as $$ select nullif(current_setting('app.org_id', true), '')::uuid $$;

-- ── Identity (global) ──────────────────────────────────────────────────────
create table users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  name          text not null,
  title         text,
  password_hash text,                 -- null when the user authenticates through Supabase/SSO
  external_id   text unique,          -- Supabase auth user id / SSO subject
  avatar_hue    int not null default 220,
  created_at    timestamptz not null default now()
);

create table sessions (
  id          text primary key,       -- sha256 of the opaque cookie token; the token itself is never stored
  user_id     uuid not null references users(id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now(),
  ip          text,
  user_agent  text
);
create index on sessions(user_id);

-- ── Organisations ──────────────────────────────────────────────────────────
create table organisations (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{2,48}$'),
  name        text not null,
  plan        text not null default 'enterprise_trial',
  -- branding: { accent, logoText, wordmark }   settings: governance + feature flags
  branding    jsonb not null default '{}'::jsonb,
  settings    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create type member_role as enum ('org_admin','creative_director','producer','artist','collaborator','viewer');

create table memberships (
  org_id      uuid not null references organisations(id) on delete cascade,
  user_id     uuid not null references users(id) on delete cascade,
  role        member_role not null,
  department  text,
  -- collaborators can be limited to specific projects: { "projectIds": [...] }
  scope       jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on memberships(user_id);

create table invitations (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organisations(id) on delete cascade,
  email       text not null,
  role        member_role not null,
  invited_by  uuid references users(id),
  status      text not null default 'pending',
  created_at  timestamptz not null default now()
);

-- ── Creative hierarchy ─────────────────────────────────────────────────────
create table studios (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organisations(id) on delete cascade,
  name        text not null,
  description text,
  created_at  timestamptz not null default now()
);

create table ips (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organisations(id) on delete cascade,
  studio_id   uuid references studios(id) on delete set null,
  slug        text not null,
  name        text not null,
  tagline     text,
  logline     text,
  status      text not null default 'development',
  cover_url   text,
  -- the brand bible: vision, audience, tone, lore, commercial strategy, rights …
  bible       jsonb not null default '{}'::jsonb,
  palette     jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (org_id, slug)
);

create table worlds (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organisations(id) on delete cascade,
  ip_id       uuid not null references ips(id) on delete cascade,
  name        text not null,
  description text,
  cover_url   text,
  created_at  timestamptz not null default now()
);

create table characters (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organisations(id) on delete cascade,
  ip_id         uuid not null references ips(id) on delete cascade,
  world_id      uuid references worlds(id) on delete set null,
  slug          text not null,
  name          text not null,
  tagline       text,
  meaning       text,
  biography     text,
  personality   text,
  psychology    text,
  visual        text,               -- canonical visual description injected into every image prompt
  palette       jsonb not null default '[]'::jsonb,
  voice         jsonb not null default '{}'::jsonb,
  relationships jsonb not null default '[]'::jsonb,
  profile       jsonb not null default '{}'::jsonb,   -- expressions, poses, animation notes, history
  cover_url     text,
  status        text not null default 'approved',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (org_id, ip_id, slug)
);

-- Persistent creative rules. Applied automatically by the context builder to
-- every generation in the modules listed in applies_to (empty = all).
create table creative_rules (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organisations(id) on delete cascade,
  ip_id         uuid not null references ips(id) on delete cascade,
  character_id  uuid references characters(id) on delete cascade,
  kind          text not null check (kind in ('fidelity','style','restriction','tone','narrative','commercial')),
  rule          text not null,
  prompt_hint   text,               -- positive phrasing for generators
  negative_hint text,               -- negative phrasing for generators
  severity      text not null default 'hard' check (severity in ('hard','soft')),
  applies_to    text[] not null default '{}',
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

create table projects (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organisations(id) on delete cascade,
  ip_id         uuid references ips(id) on delete set null,
  name          text not null,
  module        text not null check (module in ('film','game','social','audio','consumer')),
  format        text,
  status        text not null default 'concept' check (status in ('concept','development','production','review','released','paused')),
  progress      int not null default 0 check (progress between 0 and 100),
  description   text,
  cover_url     text,
  department    text,
  budget_cents  bigint not null default 0,
  spent_cents   bigint not null default 0,
  due_date      date,
  release_date  date,
  lead_id       uuid references users(id),
  character_ids uuid[] not null default '{}',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table project_tasks (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organisations(id) on delete cascade,
  project_id  uuid not null references projects(id) on delete cascade,
  title       text not null,
  stage       text not null default 'todo' check (stage in ('todo','in_progress','review','done')),
  assignee_id uuid references users(id),
  due_date    date,
  position    int not null default 0,
  created_at  timestamptz not null default now()
);

-- ── Assets ─────────────────────────────────────────────────────────────────
create table assets (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organisations(id) on delete cascade,
  ip_id         uuid references ips(id) on delete set null,
  project_id    uuid references projects(id) on delete set null,
  kind          text not null check (kind in ('image','video','audio','document','model3d','file','text')),
  title         text not null,
  description   text,
  storage_key   text,               -- private object key (local disk or Supabase Storage)
  public_url    text,               -- only for bundled demonstration placeholders
  mime          text,
  size_bytes    bigint,
  content_hash  text,               -- sha256, used for duplicate detection
  text_content  text,               -- generated scripts / extracted document text
  tags          text[] not null default '{}',
  status        text not null default 'draft' check (status in ('draft','in_review','approved','rejected','archived')),
  rights        jsonb not null default '{}'::jsonb,   -- owner, licence, territories, expiry
  -- provenance: { source: upload|generated|demo|workflow, provider, model, prompt,
  --               inheritedRules: [...], references: [...], runId, stepId, generationId }
  provenance    jsonb not null default '{}'::jsonb,
  version       int not null default 1,
  parent_id     uuid references assets(id) on delete set null,
  is_demo       boolean not null default false,
  created_by    uuid references users(id),
  created_at    timestamptz not null default now()
);
create index on assets(org_id, created_at desc);
create index on assets(org_id, content_hash);

create table asset_characters (
  org_id       uuid not null references organisations(id) on delete cascade,
  asset_id     uuid not null references assets(id) on delete cascade,
  character_id uuid not null references characters(id) on delete cascade,
  role         text not null default 'appears',   -- appears | reference_front | reference_side | reference_rear | expression | pose
  primary key (asset_id, character_id, role)
);

create table collections (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organisations(id) on delete cascade,
  name        text not null,
  description text,
  created_at  timestamptz not null default now()
);
create table collection_assets (
  org_id        uuid not null references organisations(id) on delete cascade,
  collection_id uuid not null references collections(id) on delete cascade,
  asset_id      uuid not null references assets(id) on delete cascade,
  primary key (collection_id, asset_id)
);

-- Character consistency reviews: a candidate asset judged against approved references.
create table consistency_reviews (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organisations(id) on delete cascade,
  asset_id     uuid not null references assets(id) on delete cascade,
  character_id uuid not null references characters(id) on delete cascade,
  score        int,                -- 0-100
  verdict      text not null check (verdict in ('pass','review','fail','unavailable')),
  findings     jsonb not null default '[]'::jsonb,
  provider     text,
  model        text,
  is_demo      boolean not null default false,
  created_by   uuid references users(id),
  created_at   timestamptz not null default now()
);

-- ── Knowledge (persistent creative intelligence) ───────────────────────────
create table knowledge_docs (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organisations(id) on delete cascade,
  ip_id       uuid references ips(id) on delete cascade,
  source      text not null,        -- bible | character | upload | asset | rule
  source_id   uuid,
  title       text not null,
  body        text not null,
  approved    boolean not null default true,
  created_at  timestamptz not null default now()
);

create table knowledge_chunks (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references organisations(id) on delete cascade,
  ip_id           uuid references ips(id) on delete cascade,
  doc_id          uuid not null references knowledge_docs(id) on delete cascade,
  ordinal         int not null,
  content         text not null,
  embedding       vector(512),
  embedding_model text not null,
  created_at      timestamptz not null default now()
);
create index on knowledge_chunks(org_id, ip_id);

-- ── Approvals ──────────────────────────────────────────────────────────────
create table approvals (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organisations(id) on delete cascade,
  kind          text not null check (kind in ('asset','publish','spend','workflow_gate','irreversible')),
  subject_type  text not null,
  subject_id    uuid,
  title         text not null,
  detail        text,
  thumb_url     text,
  requested_by  uuid references users(id),
  required_role member_role not null default 'creative_director',
  status        text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  decided_by    uuid references users(id),
  decision_note text,
  decided_at    timestamptz,
  meta          jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index on approvals(org_id, status);

-- ── Workflow engine ────────────────────────────────────────────────────────
create table workflows (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organisations(id) on delete cascade,
  ip_id        uuid references ips(id) on delete set null,
  name         text not null,
  description  text,
  graph        jsonb not null default '{"nodes":[],"edges":[]}'::jsonb,
  is_template  boolean not null default false,
  created_by   uuid references users(id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table workflow_runs (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organisations(id) on delete cascade,
  workflow_id  uuid not null references workflows(id) on delete cascade,
  project_id   uuid references projects(id) on delete set null,
  ip_id        uuid references ips(id) on delete set null,
  status       text not null default 'queued' check (status in ('queued','running','awaiting_approval','completed','failed','cancelled')),
  inputs       jsonb not null default '{}'::jsonb,
  graph        jsonb not null,      -- snapshot of the graph at launch, so edits never alter a running job
  cost_cents   numeric(12,2) not null default 0,
  created_by   uuid references users(id),
  created_at   timestamptz not null default now(),
  started_at   timestamptz,
  finished_at  timestamptz
);

create table workflow_steps (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organisations(id) on delete cascade,
  run_id       uuid not null references workflow_runs(id) on delete cascade,
  node_id      text not null,
  status       text not null default 'pending' check (status in ('pending','queued','running','awaiting_approval','completed','failed','skipped','rejected')),
  output       jsonb,
  asset_ids    uuid[] not null default '{}',
  provider     text,
  model        text,
  live         boolean,
  cost_cents   numeric(12,2) not null default 0,
  attempt      int not null default 0,
  error        text,
  started_at   timestamptz,
  finished_at  timestamptz,
  unique (run_id, node_id)
);

-- Background jobs (consumed by the inline runner in local mode, or worker/ in production).
create table jobs (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organisations(id) on delete cascade,
  kind         text not null,
  payload      jsonb not null default '{}'::jsonb,
  status       text not null default 'queued' check (status in ('queued','running','completed','failed')),
  attempts     int not null default 0,
  max_attempts int not null default 3,
  run_after    timestamptz not null default now(),
  locked_at    timestamptz,
  last_error   text,
  created_at   timestamptz not null default now(),
  finished_at  timestamptz
);
create index on jobs(status, run_after);

-- ── AI gateway ledger ──────────────────────────────────────────────────────
create table generations (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organisations(id) on delete cascade,
  ip_id        uuid references ips(id) on delete set null,
  user_id      uuid references users(id),
  department   text,
  provider     text not null,
  model        text not null,
  capability   text not null,
  purpose      text,
  prompt       text,
  context_refs jsonb not null default '[]'::jsonb,
  status       text not null check (status in ('succeeded','failed','blocked')),
  live         boolean not null,
  cost_cents   numeric(12,4) not null default 0,
  units        jsonb not null default '{}'::jsonb,
  latency_ms   int,
  error        text,
  output_asset_id uuid references assets(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index on generations(org_id, created_at desc);

create table budgets (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references organisations(id) on delete cascade,
  department   text not null,
  monthly_limit_cents bigint not null,
  hard_stop    boolean not null default false,
  unique (org_id, department)
);

-- ── Intelligence conversations ─────────────────────────────────────────────
create table conversations (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organisations(id) on delete cascade,
  user_id     uuid not null references users(id) on delete cascade,
  ip_id       uuid references ips(id) on delete set null,
  title       text not null,
  created_at  timestamptz not null default now()
);
create table messages (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references organisations(id) on delete cascade,
  conversation_id uuid not null references conversations(id) on delete cascade,
  role            text not null check (role in ('user','assistant')),
  content         text not null,
  plan            jsonb,
  refs            jsonb not null default '[]'::jsonb,
  live            boolean,
  created_at      timestamptz not null default now()
);

-- ── Audit ──────────────────────────────────────────────────────────────────
create table audit_log (
  id           bigserial primary key,
  org_id       uuid not null references organisations(id) on delete cascade,
  actor_id     uuid references users(id),
  action       text not null,
  target_type  text,
  target_id    text,
  summary      text,
  meta         jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index on audit_log(org_id, created_at desc);

-- ── Row-level security ─────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'organisations','memberships','invitations','studios','ips','worlds','characters','creative_rules',
    'projects','project_tasks','assets','asset_characters','collections','collection_assets',
    'consistency_reviews','knowledge_docs','knowledge_chunks','approvals','workflows','workflow_runs',
    'workflow_steps','jobs','generations','budgets','conversations','messages','audit_log'
  ] loop
    execute format('alter table %I enable row level security', t);
    if t = 'organisations' then
      execute format('create policy tenant_isolation on %I using (id = cast_current_org()) with check (id = cast_current_org())', t);
    else
      execute format('create policy tenant_isolation on %I using (org_id = cast_current_org()) with check (org_id = cast_current_org())', t);
    end if;
    execute format('grant select, insert, update, delete on %I to cast_app', t);
  end loop;
end $$;

-- The audit log is append-only for the application role.
revoke update, delete on audit_log from cast_app;
grant usage, select on sequence audit_log_id_seq to cast_app;
-- Tenant role may read colleagues' directory entries (never credentials), and
-- only for users who are members of the current organisation.
alter table users enable row level security;
create policy colleagues_only on users for select using (
  exists (select 1 from memberships m where m.user_id = users.id and m.org_id = cast_current_org())
);
grant select (id, email, name, title, avatar_hue) on users to cast_app;

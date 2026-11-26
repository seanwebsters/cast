/**
 * Database access.
 *
 * Two drivers share one SQL dialect (Postgres):
 *  - `postgres` (DATABASE_URL set): Supabase / any managed Postgres. Production.
 *  - `pglite`   (no DATABASE_URL): embedded Postgres + pgvector compiled to WASM,
 *    persisted under .data/. Local development and demos with zero setup.
 *
 * Callers never touch the driver directly. Use:
 *  - tenantTx(orgId, userId, fn): every product query. Runs as role cast_app
 *    with app.org_id set, so row-level security confines it to one tenant.
 *  - systemTx(fn): authentication, migrations, job claiming. Owner connection.
 */
import fs from 'node:fs';
import path from 'node:path';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = any; // raw SQL rows; callers narrow with q.query<T>()
export interface Q {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  one<T = Row>(sql: string, params?: unknown[]): Promise<T | null>;
}
export type TxRunner = <T>(fn: (q: Q) => Promise<T>) => Promise<T>;
interface Driver {
  kind: 'pglite' | 'postgres';
  tx: TxRunner;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

function wrap(run: (sql: string, params: unknown[]) => Promise<Row[]>): Q {
  return {
    query: (sql, params = []) => run(sql, params) as Promise<any[]>,
    one: async (sql, params = []) => ((await run(sql, params))[0] as any) ?? null,
  };
}

async function makePglite(): Promise<Driver> {
  const { PGlite } = await import('@electric-sql/pglite');
  const { vector } = await import('@electric-sql/pglite-pgvector');
  const memory = process.env.CAST_DB_MEMORY === '1';
  const dir = process.env.CAST_DATA_DIR ?? path.join(process.cwd(), '.data');
  if (!memory) fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite({ ...(memory ? {} : { dataDir: path.join(dir, 'pglite') }), extensions: { vector } });
  await db.waitReady;
  return {
    kind: 'pglite',
    tx: (fn) => db.transaction(async (t) => fn(wrap(async (s, p) => (await t.query(s, p)).rows as Row[]))),
    exec: async (sql) => {
      await db.exec(sql);
    },
    close: () => db.close(),
  };
}

async function makePostgres(url: string): Promise<Driver> {
  const { default: postgres } = await import('postgres');
  const sql = postgres(url, {
    max: Number(process.env.DATABASE_POOL_SIZE ?? 10),
    prepare: false, // compatible with Supabase's transaction pooler
    idle_timeout: 20,
  });
  return {
    kind: 'postgres',
    tx: (fn) => sql.begin(async (t) => fn(wrap(async (s, p) => (await t.unsafe(s, p as any[])) as unknown as Row[]))) as Promise<any>,
    exec: async (s) => {
      await sql.unsafe(s);
    },
    close: () => sql.end(),
  };
}

const g = globalThis as unknown as { __castDb?: Promise<Driver> };

export function driver(): Promise<Driver> {
  if (!g.__castDb) {
    g.__castDb = (async () => {
      const url = process.env.DATABASE_URL;
      const d = url ? await makePostgres(url) : await makePglite();
      // Local mode is zero-config: migrate and seed on first boot.
      if (d.kind === 'pglite' || process.env.CAST_AUTO_MIGRATE === '1') {
        await migrate(d);
        if (process.env.CAST_SKIP_SEED !== '1') {
          const { seedIfEmpty } = await import('../seed');
          await seedIfEmpty(d.tx);
        }
      }
      return d;
    })();
    g.__castDb.catch(() => {
      g.__castDb = undefined;
    });
  }
  return g.__castDb;
}

export async function dbKind() {
  return (await driver()).kind;
}

export async function migrate(d?: Driver) {
  d = d ?? (await driver());
  await d.exec(`create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())`);
  const dir = path.join(process.cwd(), 'db', 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    const done = await d.tx((q) => q.one(`select 1 from _migrations where name = $1`, [f]));
    if (done) continue;
    const body = fs.readFileSync(path.join(dir, f), 'utf8');
    await d.exec(`begin;\n${body}\ninsert into _migrations(name) values ('${f.replace(/'/g, "''")}');\ncommit;`);
  }
}

/** Owner connection. Bypasses RLS: only for auth, migrations, seeding and the job claimer. */
export async function systemTx<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  return (await driver()).tx(fn);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === 'string' && UUID.test(s);

/** Tenant-scoped transaction. Row-level security restricts every statement to orgId. */
export async function tenantTx<T>(orgId: string, userId: string | null, fn: (q: Q) => Promise<T>): Promise<T> {
  if (!isUuid(orgId)) throw new Error('Invalid organisation id');
  return (await driver()).tx(async (q) => {
    await q.query(`set local role cast_app`);
    await q.query(`select set_config('app.org_id', $1, true), set_config('app.user_id', $2, true)`, [orgId, userId ?? '']);
    return fn(q);
  });
}

export const json = (v: unknown) => JSON.stringify(v ?? null);

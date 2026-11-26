/**
 * CAST worker service: consumes the Postgres job queue (workflow stages,
 * knowledge re-indexing, retention maintenance). Run one or more instances
 * alongside the web app in production:  DATABASE_URL=... npm run worker
 *
 * Long-running generation must not run inside serverless request handlers;
 * this process has no request timeout and claims jobs with SKIP LOCKED so
 * instances scale horizontally.
 */
import { driver, systemTx } from '../src/lib/db';
import { processOne } from '../src/lib/jobs/runner';
import { enqueue } from '../src/lib/jobs/queue';

const CONCURRENCY = Number(process.env.CAST_WORKER_CONCURRENCY ?? 4);
const IDLE_MS = 1500;
let stopping = false;

async function loop(id: number) {
  while (!stopping) {
    try {
      const worked = await processOne();
      if (!worked) await new Promise((r) => setTimeout(r, IDLE_MS));
    } catch (e) {
      console.error(`[worker ${id}]`, e);
      await new Promise((r) => setTimeout(r, IDLE_MS * 2));
    }
  }
}

/** Nightly: queue retention maintenance for every organisation. */
async function scheduleMaintenance() {
  const orgs = await systemTx((q) => q.query<{ id: string; days: number }>(`select id, coalesce((settings->>'retentionDays')::int, 365) as days from organisations`));
  for (const o of orgs) await systemTx((q) => enqueue(q, o.id, 'maintenance.retention', { days: o.days }));
}

(async () => {
  const d = await driver();
  if (d.kind === 'pglite') console.warn('[worker] No DATABASE_URL: using the local embedded database. In local mode the web server already runs jobs inline.');
  console.log(`[worker] started with concurrency ${CONCURRENCY} (${d.kind})`);
  await scheduleMaintenance();
  setInterval(() => scheduleMaintenance().catch(console.error), 24 * 3600_000).unref();
  const stop = () => { stopping = true; console.log('[worker] draining…'); setTimeout(() => process.exit(0), 30_000).unref(); };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
  await Promise.all(Array.from({ length: CONCURRENCY }, (_, i) => loop(i)));
  await d.close();
  process.exit(0);
})();

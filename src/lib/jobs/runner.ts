/**
 * Job runner. Used two ways:
 *  - inline, inside the Next.js server process (local/PGlite mode, or when
 *    CAST_INLINE_WORKER=1), started lazily on first request;
 *  - standalone via `npm run worker` (worker/index.ts) for production, where
 *    long-running generation must not live inside serverless functions.
 */
import { tenantTx } from '@/lib/db';
import { claim, complete, fail, onKick, type Job } from './queue';
import { advance, markStepFailed, runStep } from '@/lib/workflows/engine';

async function handle(job: Job) {
  switch (job.kind) {
    case 'workflow.advance':
      return advance(job.org_id, job.payload.runId);
    case 'workflow.step':
      return runStep(job.org_id, job.payload.runId, job.payload.nodeId);
    case 'knowledge.reindex': {
      const { reindexIp } = await import('@/lib/services/knowledge');
      return reindexIp(job.org_id, job.payload.ipId, job.payload.userId ?? null);
    }
    case 'maintenance.retention': {
      const days = Number(job.payload.days ?? 365);
      return tenantTx(job.org_id, null, (q) =>
        q.query(`update generations set prompt = null, context_refs = '[]'::jsonb where created_at < now() - ($1 || ' days')::interval and prompt is not null`, [String(days)]),
      );
    }
  }
}

async function onFinalFailure(job: Job, error: string) {
  if (job.kind === 'workflow.step') await markStepFailed(job.org_id, job.payload.runId, job.payload.nodeId, error);
}

export async function processOne(): Promise<boolean> {
  const job = await claim();
  if (!job) return false;
  try {
    await handle(job);
    await complete(job.id);
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    const retrying = await fail(job, msg);
    if (!retrying) await onFinalFailure(job, msg).catch(() => {});
    console.error(`[cast:jobs] ${job.kind} ${job.id} failed${retrying ? ' (will retry)' : ''}: ${msg}`);
  }
  return true;
}

const g = globalThis as unknown as { __castRunner?: { active: number; timer?: NodeJS.Timeout } };
const CONCURRENCY = Number(process.env.CAST_WORKER_CONCURRENCY ?? 3);

function pump() {
  const r = g.__castRunner!;
  if (r.active >= CONCURRENCY) return;
  r.active++;
  processOne()
    .then((more) => {
      r.active--;
      if (more) { pump(); pump(); }
    })
    .catch((e) => {
      r.active--;
      console.error('[cast:jobs] runner error', e);
    });
}

/** Start the in-process runner once per server process. */
export function ensureInlineRunner() {
  if (process.env.CAST_INLINE_WORKER === '0') return;
  if (process.env.DATABASE_URL && process.env.CAST_INLINE_WORKER !== '1') return; // production uses worker/
  if (g.__castRunner) return;
  g.__castRunner = { active: 0 };
  onKick(() => setTimeout(() => { pump(); pump(); pump(); }, 10));
  g.__castRunner.timer = setInterval(() => pump(), 2000);
  g.__castRunner.timer.unref?.();
}

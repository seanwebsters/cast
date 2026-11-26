/**
 * Postgres-backed job queue. Jobs are claimed with FOR UPDATE SKIP LOCKED, so
 * any number of workers (the inline runner in local mode, or `npm run worker`
 * processes in production) can consume safely.
 */
import { json, systemTx, type Q } from '@/lib/db';

export type JobKind = 'workflow.advance' | 'workflow.step' | 'knowledge.reindex' | 'maintenance.retention';

export async function enqueue(q: Q, orgId: string, kind: JobKind, payload: Record<string, unknown>, opts: { maxAttempts?: number; delayMs?: number } = {}) {
  await q.query(`insert into jobs(org_id, kind, payload, max_attempts, run_after) values ($1,$2,$3::jsonb,$4, now() + ($5 || ' milliseconds')::interval)`, [
    orgId, kind, json(payload), opts.maxAttempts ?? 3, String(opts.delayMs ?? 0),
  ]);
  kick();
}

export interface Job {
  id: string;
  org_id: string;
  kind: JobKind;
  payload: any;
  attempts: number;
  max_attempts: number;
}

export async function claim(): Promise<Job | null> {
  return systemTx(async (q) => {
    // recover jobs whose worker died
    await q.query(`update jobs set status = 'queued', locked_at = null where status = 'running' and locked_at < now() - interval '15 minutes'`);
    return q.one<Job>(
      `update jobs set status = 'running', locked_at = now(), attempts = attempts + 1
        where id = (select id from jobs where status = 'queued' and run_after <= now() order by created_at for update skip locked limit 1)
        returning id, org_id, kind, payload, attempts, max_attempts`,
    );
  });
}

export async function complete(id: string) {
  await systemTx((q) => q.query(`update jobs set status = 'completed', finished_at = now(), locked_at = null where id = $1`, [id]));
}

/** Returns true when the job will be retried. */
export async function fail(job: Job, error: string) {
  const retry = job.attempts < job.max_attempts;
  await systemTx((q) =>
    q.query(
      retry
        ? `update jobs set status = 'queued', locked_at = null, last_error = $2, run_after = now() + ($3 || ' seconds')::interval where id = $1`
        : `update jobs set status = 'failed', locked_at = null, last_error = $2, finished_at = now() where id = $1`,
      retry ? [job.id, error.slice(0, 2000), String(5 * 3 ** (job.attempts - 1))] : [job.id, error.slice(0, 2000)],
    ),
  );
  return retry;
}

// Inline runner hook (registered by runner.ts) so enqueue() can wake it immediately.
const g = globalThis as unknown as { __castKick?: () => void };
export function kick() {
  g.__castKick?.();
}
export function onKick(fn: () => void) {
  g.__castKick = fn;
}

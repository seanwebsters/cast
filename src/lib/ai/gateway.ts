/**
 * CAST AI Model Gateway.
 *
 * The single entry point for every model call on the platform. Responsibilities:
 *  - capability matching and model selection (explicit "provider:model" or policy default)
 *  - organisation provider restrictions (settings.allowedProviders)
 *  - department budgets (hard stops) and cost estimation
 *  - rate limiting per organisation × provider
 *  - timeouts, retries with exponential backoff on retryable failures
 *  - the generation ledger (usage, cost, latency, provenance) for every attempt
 *
 * Provider credentials are read from server environment variables only and
 * never leave the server.
 */
import { tenantTx, json } from '@/lib/db';
import { anthropic } from './providers/anthropic';
import { demo } from './providers/demo';
import { openai } from './providers/openai';
import { PLANNED } from './providers/planned';
import type { AiRequest, AiResult, Capability, ProviderAdapter } from './types';
import { BudgetExceededError, NoProviderError, ProviderError, RateLimitedError } from './types';

export const PROVIDERS: ProviderAdapter[] = [anthropic, openai, ...PLANNED, demo];
export const provider = (id: string) => PROVIDERS.find((p) => p.id === id);

const DEFAULTS: Partial<Record<Capability, string[]>> = {
  text: [process.env.CAST_DEFAULT_TEXT_MODEL, 'anthropic:claude-sonnet-5-5', 'openai:gpt-5.4-mini'].filter(Boolean) as string[],
  vision: [process.env.CAST_DEFAULT_VISION_MODEL, 'anthropic:claude-sonnet-5-5', 'openai:gpt-5.4-mini'].filter(Boolean) as string[],
  image: [process.env.CAST_DEFAULT_IMAGE_MODEL, 'openai:gpt-image-1.5'].filter(Boolean) as string[],
  'audio.tts': ['openai:gpt-4o-mini-tts'],
  embedding: ['openai:text-embedding-3-small'],
};

export interface GatewayCtx {
  orgId: string;
  userId: string | null;
  ipId?: string | null;
  department?: string | null;
  allowedProviders?: string[];
}

export interface ModelOption {
  ref: string;
  provider: string;
  providerName: string;
  model: string;
  label: string;
  status: 'live' | 'not_configured' | 'restricted' | 'planned' | 'demo';
}

function allowed(p: ProviderAdapter, ctx: Pick<GatewayCtx, 'allowedProviders'>) {
  if (p.kind === 'demo') return true;
  return !ctx.allowedProviders?.length || ctx.allowedProviders.includes(p.id);
}

/** Every model the gateway knows for a capability, with its availability for this organisation. */
export function modelOptions(capability: Capability, ctx: Pick<GatewayCtx, 'allowedProviders'>): ModelOption[] {
  const out: ModelOption[] = [];
  for (const p of PROVIDERS)
    for (const m of p.models)
      if (m.capability.includes(capability))
        out.push({
          ref: `${p.id}:${m.id}`, provider: p.id, providerName: p.name, model: m.id, label: m.label,
          status: p.kind === 'planned' ? 'planned' : p.kind === 'demo' ? 'demo' : !p.configured() ? 'not_configured' : !allowed(p, ctx) ? 'restricted' : 'live',
        });
  return out;
}

/** Resolve the model to use. Returns null when no live provider can serve the capability. */
export function resolveModel(capability: Capability, ctx: Pick<GatewayCtx, 'allowedProviders'>, ref?: string | null) {
  const candidates = ref && ref !== 'auto' ? [ref] : DEFAULTS[capability] ?? [];
  for (const c of candidates) {
    const [pid, mid] = c.split(':');
    const p = provider(pid);
    if (!p || p.kind !== 'live' || !p.configured() || !allowed(p, ctx)) continue;
    if (!p.models.some((m) => m.id === mid && m.capability.includes(capability))) continue;
    return { adapter: p, model: mid };
  }
  if (!ref || ref === 'auto') {
    // fall back to any live, allowed provider that serves the capability
    for (const p of PROVIDERS) {
      if (p.kind !== 'live' || !p.configured() || !allowed(p, ctx)) continue;
      const m = p.models.find((x) => x.capability.includes(capability));
      if (m) return { adapter: p, model: m.id };
    }
  }
  return null;
}

export function hasLive(capability: Capability, ctx: Pick<GatewayCtx, 'allowedProviders'> = {}) {
  return resolveModel(capability, ctx) !== null;
}

/** Estimated cost (cents) of a request before it runs. */
export function estimateCents(capability: Capability, ref: string | null, size = 1) {
  const r = ref ? ref.split(':') : null;
  const m = r ? provider(r[0])?.models.find((x) => x.id === r[1]) : null;
  const p = m?.price ?? {};
  switch (capability) {
    case 'image': return (p.perImage ?? 5) * size;
    case 'text': case 'vision': return ((p.inPerMTok ?? 100) * 3000 + (p.outPerMTok ?? 500) * 1500) / 1e6 * size;
    case 'audio.tts': return ((p.perMChar ?? 1500) * 1500) / 1e6 * size;
    case 'video': return 150 * size; // planning estimate for a 5s clip on a premium video model
    default: return 0;
  }
}

// ── Rate limiting (token bucket per org × provider, per server instance) ──────
const buckets = new Map<string, { tokens: number; at: number }>();
const RPM = Number(process.env.CAST_RATE_LIMIT_RPM ?? 60);
function takeToken(key: string) {
  const now = Date.now();
  const b = buckets.get(key) ?? { tokens: RPM, at: now };
  b.tokens = Math.min(RPM, b.tokens + ((now - b.at) / 60000) * RPM);
  b.at = now;
  if (b.tokens < 1) throw new RateLimitedError(((1 - b.tokens) / RPM) * 60000);
  b.tokens -= 1;
  buckets.set(key, b);
}

async function checkBudget(ctx: GatewayCtx) {
  if (!ctx.department) return;
  const row = await tenantTx(ctx.orgId, ctx.userId, (q) =>
    q.one<{ limit: number; hard: boolean; spent: number }>(
      `select b.monthly_limit_cents::float8 as limit, b.hard_stop as hard,
              coalesce((select sum(cost_cents) from generations g where g.department = b.department and g.created_at >= date_trunc('month', now())),0)::float8 as spent
         from budgets b where b.department = $1`,
      [ctx.department],
    ),
  );
  if (row?.hard && row.spent >= row.limit)
    throw new BudgetExceededError(`The ${ctx.department} AI budget for this month is exhausted. An organisation admin can raise it in Organisation → Budgets.`);
}

export interface GenerateOptions {
  model?: string | null;
  purpose: string;
  /** Permit a clearly-labelled demonstration output when no live provider is connected. */
  allowDemo?: boolean;
  contextRefs?: unknown[];
  timeoutMs?: number;
  retries?: number;
  /** Skip writing a ledger row (used for high-volume embedding calls, which are summarised instead). */
  quiet?: boolean;
}

export async function generate(ctx: GatewayCtx, req: AiRequest, opts: GenerateOptions): Promise<AiResult & { generationId: string | null }> {
  const resolved = resolveModel(req.capability, ctx, opts.model);
  const adapter = resolved?.adapter ?? (opts.allowDemo && demo.capabilities.includes(req.capability) ? demo : null);
  const model = resolved?.model ?? demo.models.find((m) => m.capability.includes(req.capability))?.id;
  const promptText = 'prompt' in req ? req.prompt : 'text' in req ? req.text : req.capability === 'embedding' ? `${req.input.length} inputs` : '';

  const ledger = async (status: 'succeeded' | 'failed' | 'blocked', r: Partial<AiResult>, error?: string) => {
    if (opts.quiet && status === 'succeeded') return null;
    const row = await tenantTx(ctx.orgId, ctx.userId, (q) =>
      q.one<{ id: string }>(
        `insert into generations(org_id, ip_id, user_id, department, provider, model, capability, purpose, prompt, context_refs, status, live, cost_cents, units, latency_ms, error)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14::jsonb,$15,$16) returning id`,
        [ctx.orgId, ctx.ipId ?? null, ctx.userId, ctx.department ?? null, r.provider ?? adapter?.id ?? 'none', r.model ?? model ?? 'none', req.capability,
          opts.purpose, promptText.slice(0, 8000), json(opts.contextRefs ?? []), status, r.live ?? false, r.costCents ?? 0, json(r.units ?? {}), r.latencyMs ?? null, error ?? null],
      ),
    );
    return row?.id ?? null;
  };

  if (!adapter || !model) {
    const msg = `No live ${req.capability} provider is connected${ctx.allowedProviders?.length ? ' or permitted for this organisation' : ''}.`;
    await ledger('blocked', {}, msg);
    throw new NoProviderError(msg);
  }

  try {
    if (adapter.kind === 'live') {
      await checkBudget(ctx);
      takeToken(`${ctx.orgId}:${adapter.id}`);
    }
  } catch (e: any) {
    await ledger('blocked', { provider: adapter.id, model }, e.message);
    throw e;
  }

  const retries = opts.retries ?? 2;
  let last: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const started = Date.now();
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), opts.timeoutMs ?? (req.capability === 'image' ? 180_000 : 90_000));
    try {
      const r = await adapter.run(model, req, ac.signal);
      const result: AiResult = { ...r, latencyMs: Date.now() - started };
      const generationId = await ledger('succeeded', result);
      return { ...result, generationId };
    } catch (e) {
      last = e;
      const retryable = e instanceof ProviderError && e.retryable;
      if (!retryable || attempt === retries) break;
      await new Promise((r) => setTimeout(r, 600 * 3 ** attempt));
    } finally {
      clearTimeout(timer);
    }
  }
  const message = last instanceof Error ? last.message : String(last);
  await ledger('failed', { provider: adapter.id, model, live: adapter.kind === 'live' }, message);
  throw last instanceof Error ? last : new Error(message);
}

/** Parse JSON from a model response, tolerating code fences. */
export function parseJson<T = any>(text: string | undefined): T | null {
  if (!text) return null;
  const s = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
  try {
    return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  } catch {
    return null;
  }
}

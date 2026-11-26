import 'server-only';
import type { ActionResult } from '@/components/ui-client';
import { ForbiddenError } from './ctx';
import { BudgetExceededError, NoProviderError, ProviderError, RateLimitedError } from '@/lib/ai/types';

/** Run a server action body and convert failures into a user-facing ActionResult. */
export async function act(fn: () => Promise<ActionResult | void>): Promise<ActionResult> {
  try {
    return (await fn()) ?? { ok: true };
  } catch (e: any) {
    if (typeof e?.digest === 'string' && /^NEXT_(REDIRECT|NOT_FOUND|HTTP_ERROR)/.test(e.digest)) throw e;
    if (e instanceof ForbiddenError) return { ok: false, error: `Your role doesn’t allow this (${e.permission}). Ask an organisation admin.` };
    if (e instanceof NoProviderError || e instanceof BudgetExceededError || e instanceof RateLimitedError) return { ok: false, error: e.message };
    if (e instanceof ProviderError) return { ok: false, error: `The AI provider returned an error: ${e.message}` };
    if (e?.issues) return { ok: false, error: e.issues.map((i: any) => i.message).join(' ') };
    console.error('[cast:action]', e);
    return { ok: false, error: e?.message ? String(e.message).slice(0, 300) : 'Something went wrong.' };
  }
}

export const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};
export const strs = (fd: FormData, k: string) => fd.getAll(k).filter((v): v is string => typeof v === 'string' && v.length > 0);

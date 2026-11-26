import { ProviderError } from '../types';

/** fetch wrapper that converts HTTP failures to ProviderError with a retryable flag. Never logs secrets. */
export async function call(provider: string, url: string, init: RequestInit & { signal: AbortSignal }): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (e: any) {
    if (init.signal.aborted) throw new ProviderError('Request timed out', provider, undefined, true);
    throw new ProviderError(`Network error: ${e?.message ?? e}`, provider, undefined, true);
  }
  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.text();
      detail = (JSON.parse(body)?.error?.message as string) ?? body.slice(0, 300);
    } catch {
      /* ignore */
    }
    const retryable = res.status === 429 || res.status >= 500;
    throw new ProviderError(`${provider} ${res.status}: ${detail || res.statusText}`, provider, res.status, retryable);
  }
  return res;
}

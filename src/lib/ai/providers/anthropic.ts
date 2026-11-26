import type { ProviderAdapter } from '../types';
import { ProviderError } from '../types';
import { call } from './http';

const key = () => process.env.ANTHROPIC_API_KEY ?? '';

export const anthropic: ProviderAdapter = {
  id: 'anthropic',
  name: 'Anthropic',
  kind: 'live',
  capabilities: ['text', 'vision'],
  envKeys: ['ANTHROPIC_API_KEY'],
  dataPolicy:
    'API traffic. Under Anthropic’s published commercial terms, API inputs and outputs are not used to train models by default. Retention follows your organisation’s agreement; zero-data-retention is available by arrangement.',
  models: [
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', capability: ['text', 'vision'], price: { inPerMTok: 500, outPerMTok: 2500 } },
    { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', capability: ['text', 'vision'], price: { inPerMTok: 300, outPerMTok: 1500 } },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', capability: ['text', 'vision'], price: { inPerMTok: 100, outPerMTok: 500 } },
  ],
  configured: () => key().length > 0,

  async run(model, req, signal) {
    if (req.capability !== 'text' && req.capability !== 'vision') throw new ProviderError(`Anthropic adapter does not support ${req.capability}`, 'anthropic');
    const m = this.models.find((x) => x.id === model)!;
    const content: any[] = [];
    if (req.capability === 'vision')
      for (const im of req.images) content.push({ type: 'image', source: { type: 'base64', media_type: im.mime, data: im.data.toString('base64') } });
    content.push({ type: 'text', text: req.json ? `${req.prompt}\n\nRespond with a single JSON object and nothing else.` : req.prompt });
    const res = await call('anthropic', 'https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal,
      headers: { 'x-api-key': key(), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: (req as any).maxTokens ?? 4000, system: req.system, messages: [{ role: 'user', content }] }),
    });
    const d = await res.json();
    let text: string = (d.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');
    if (req.json) text = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    const tin = d.usage?.input_tokens ?? 0;
    const tout = d.usage?.output_tokens ?? 0;
    return {
      provider: 'anthropic', model, live: true, text,
      units: { inputTokens: tin, outputTokens: tout },
      costCents: (tin / 1e6) * (m.price.inPerMTok ?? 0) + (tout / 1e6) * (m.price.outPerMTok ?? 0),
    };
  },
};

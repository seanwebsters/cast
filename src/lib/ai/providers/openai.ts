import type { ProviderAdapter, AiRequest } from '../types';
import { ProviderError } from '../types';
import { call } from './http';

const BASE = process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1';
const key = () => process.env.OPENAI_API_KEY ?? '';
const auth = () => ({ Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json' });

export const openai: ProviderAdapter = {
  id: 'openai',
  name: 'OpenAI',
  kind: 'live',
  capabilities: ['text', 'vision', 'image', 'audio.tts', 'embedding'],
  envKeys: ['OPENAI_API_KEY'],
  dataPolicy:
    'API traffic. Under OpenAI’s published API terms, API inputs and outputs are not used to train models by default and may be retained for up to 30 days for abuse monitoring. Confirm against your organisation’s agreement.',
  models: [
    { id: 'gpt-5.4-mini', label: 'GPT-5.4 mini', capability: ['text', 'vision'], price: { inPerMTok: 25, outPerMTok: 200 } },
    { id: 'gpt-5.4', label: 'GPT-5.4', capability: ['text', 'vision'], price: { inPerMTok: 125, outPerMTok: 1000 } },
    { id: 'gpt-image-1.5', label: 'GPT Image 1.5', capability: ['image'], price: { perImage: 5 }, notes: 'Medium quality, estimated per image' },
    { id: 'gpt-4o-mini-tts', label: 'GPT-4o mini TTS', capability: ['audio.tts'], price: { perMChar: 1500 } },
    { id: 'text-embedding-3-small', label: 'text-embedding-3-small (512d)', capability: ['embedding'], price: { inPerMTok: 2 } },
  ],
  configured: () => key().length > 0,

  async run(model, req: AiRequest, signal) {
    const m = this.models.find((x) => x.id === model)!;
    if (req.capability === 'text' || req.capability === 'vision') {
      const content: any[] = [{ type: 'text', text: req.prompt }];
      if (req.capability === 'vision')
        for (const im of req.images) content.push({ type: 'image_url', image_url: { url: `data:${im.mime};base64,${im.data.toString('base64')}` } });
      const body: any = {
        model,
        messages: [...(req.system ? [{ role: 'system', content: req.system }] : []), { role: 'user', content }],
        max_completion_tokens: (req as any).maxTokens ?? 4000,
      };
      if (req.json) body.response_format = { type: 'json_object' };
      const res = await call('openai', `${BASE}/chat/completions`, { method: 'POST', headers: auth(), body: JSON.stringify(body), signal });
      const d = await res.json();
      const text: string = d.choices?.[0]?.message?.content ?? '';
      if (!text) throw new ProviderError('Empty response from model', 'openai', 200, true);
      const tin = d.usage?.prompt_tokens ?? 0;
      const tout = d.usage?.completion_tokens ?? 0;
      return {
        provider: 'openai', model, live: true, text,
        units: { inputTokens: tin, outputTokens: tout },
        costCents: (tin / 1e6) * (m.price.inPerMTok ?? 0) + (tout / 1e6) * (m.price.outPerMTok ?? 0),
      };
    }
    if (req.capability === 'image') {
      const res = await call('openai', `${BASE}/images/generations`, {
        method: 'POST', headers: auth(), signal,
        body: JSON.stringify({ model, prompt: req.prompt, size: req.size ?? '1024x1024', quality: req.quality ?? 'medium', n: 1 }),
      });
      const d = await res.json();
      const b64 = d.data?.[0]?.b64_json;
      if (!b64) throw new ProviderError('No image returned', 'openai', 200, true);
      return { provider: 'openai', model, live: true, data: Buffer.from(b64, 'base64'), mime: 'image/png', units: { images: 1 }, costCents: m.price.perImage ?? 0 };
    }
    if (req.capability === 'audio.tts') {
      const res = await call('openai', `${BASE}/audio/speech`, {
        method: 'POST', headers: auth(), signal,
        body: JSON.stringify({ model, input: req.text, voice: req.voice ?? 'sage', instructions: req.instructions, response_format: 'mp3' }),
      });
      const data = Buffer.from(await res.arrayBuffer());
      return { provider: 'openai', model, live: true, data, mime: 'audio/mpeg', units: { characters: req.text.length }, costCents: (req.text.length / 1e6) * (m.price.perMChar ?? 0) };
    }
    if (req.capability === 'embedding') {
      const res = await call('openai', `${BASE}/embeddings`, { method: 'POST', headers: auth(), signal, body: JSON.stringify({ model, input: req.input, dimensions: 512 }) });
      const d = await res.json();
      const tokens = d.usage?.total_tokens ?? 0;
      return { provider: 'openai', model, live: true, embeddings: d.data.map((x: any) => x.embedding), units: { inputTokens: tokens }, costCents: (tokens / 1e6) * (m.price.inPerMTok ?? 0) };
    }
    throw new ProviderError(`OpenAI adapter does not support ${req.capability}`, 'openai');
  },
};

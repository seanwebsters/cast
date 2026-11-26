import type { ProviderAdapter } from '../types';
import { ProviderError } from '../types';
import { localEmbed } from '../local-embed';

/**
 * Demonstration provider. Used only when no live provider is connected for a
 * capability AND the caller opted in with allowDemo. Every output is recorded
 * with live=false and rendered with a "Demonstration" label in the UI.
 */
const DEMO_IMAGES = [
  '/demo/hero-calmlings.jpg', '/demo/env-island.jpg', '/demo/env-garden.jpg', '/demo/env-treehouse-night.jpg',
  '/demo/scene-holiday.jpg', '/demo/scene-sunset-road.jpg', '/demo/scene-waterfall.jpg', '/demo/scene-sun.jpg',
];

function pick(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return DEMO_IMAGES[h % DEMO_IMAGES.length];
}

export const demo: ProviderAdapter = {
  id: 'demo',
  name: 'CAST Demonstration',
  kind: 'demo',
  capabilities: ['text', 'image', 'embedding'],
  envKeys: [],
  dataPolicy: 'Runs inside CAST. No data leaves the deployment. Outputs are placeholders, not generations.',
  models: [
    { id: 'demo-text', label: 'Demonstration text (templated)', capability: ['text'], price: {} },
    { id: 'demo-image', label: 'Demonstration image (bundled placeholder)', capability: ['image'], price: {} },
    { id: 'cast-local-hash-512', label: 'CAST local lexical embeddings (512d)', capability: ['embedding'], price: {}, notes: 'Feature-hashed lexical vectors. Works offline; lower recall than a neural embedding model.' },
  ],
  configured: () => true,
  async run(model, req) {
    if (req.capability === 'embedding')
      return { provider: 'demo', model: 'cast-local-hash-512', live: false, embeddings: req.input.map(localEmbed), units: {}, costCents: 0 };
    if (req.capability === 'image')
      return { provider: 'demo', model: 'demo-image', live: false, publicUrl: pick(req.prompt), mime: 'image/jpeg', units: { images: 1 }, costCents: 0 };
    if (req.capability === 'text')
      return {
        provider: 'demo', model: 'demo-text', live: false, units: {}, costCents: 0,
        text: req.json ? '{}' : 'Demonstration output: connect a language model provider (Anthropic or OpenAI) in Organisation → AI providers to generate real content.',
      };
    throw new ProviderError(`No demonstration output for ${req.capability}`, 'demo');
  },
};

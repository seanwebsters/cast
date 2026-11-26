export type Capability = 'text' | 'vision' | 'image' | 'video' | 'audio.tts' | 'audio.music' | 'audio.sfx' | 'embedding' | 'model3d';

export const CAPABILITY_LABEL: Record<Capability, string> = {
  text: 'Language',
  vision: 'Vision review',
  image: 'Image',
  video: 'Video',
  'audio.tts': 'Voice',
  'audio.music': 'Music',
  'audio.sfx': 'Sound design',
  embedding: 'Embeddings',
  model3d: '3D',
};

export interface ModelInfo {
  id: string;
  label: string;
  capability: Capability[];
  /** Estimated list price, USD cents. Unit depends on capability. */
  price: { inPerMTok?: number; outPerMTok?: number; perImage?: number; perMChar?: number; perSecond?: number; perAsset?: number };
  notes?: string;
}

export type AiRequest =
  | { capability: 'text'; system?: string; prompt: string; json?: boolean; maxTokens?: number }
  | { capability: 'vision'; system?: string; prompt: string; images: { mime: string; data: Buffer }[]; json?: boolean }
  | { capability: 'image'; prompt: string; size?: '1024x1024' | '1536x1024' | '1024x1536'; quality?: 'low' | 'medium' | 'high' }
  | { capability: 'audio.tts'; text: string; voice?: string; instructions?: string }
  | { capability: 'embedding'; input: string[] }
  | { capability: 'video' | 'audio.music' | 'audio.sfx' | 'model3d'; prompt: string; references?: string[] };

export interface AiResult {
  provider: string;
  model: string;
  live: boolean;
  text?: string;
  data?: Buffer;
  mime?: string;
  /** For demonstration outputs that reuse a bundled placeholder. */
  publicUrl?: string;
  embeddings?: number[][];
  units: Record<string, number | undefined>;
  costCents: number;
  latencyMs: number;
}

export interface ProviderAdapter {
  id: string;
  name: string;
  kind: 'live' | 'demo' | 'planned';
  capabilities: Capability[];
  models: ModelInfo[];
  /** Human-readable summary of the provider's data handling, shown to admins. */
  dataPolicy: string;
  envKeys: string[];
  configured(): boolean;
  run(model: string, req: AiRequest, signal: AbortSignal): Promise<Omit<AiResult, 'latencyMs'>>;
}

export class ProviderError extends Error {
  constructor(
    message: string,
    public provider: string,
    public status?: number,
    public retryable = false,
  ) {
    super(message);
  }
}
export class NoProviderError extends Error {}
export class BudgetExceededError extends Error {}
export class RateLimitedError extends Error {
  constructor(public retryAfterMs: number) {
    super(`Rate limited. Retry in ${Math.ceil(retryAfterMs / 1000)}s`);
  }
}

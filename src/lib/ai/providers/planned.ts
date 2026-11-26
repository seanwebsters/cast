import type { Capability, ModelInfo, ProviderAdapter } from '../types';
import { ProviderError } from '../types';

/**
 * Providers with a registered capability profile but no adapter implementation
 * yet. They appear in the gateway catalogue as "Not connected" and can never be
 * selected for execution, so nothing pretends to work.
 */
function planned(id: string, name: string, capabilities: Capability[], models: ModelInfo[], envKeys: string[], dataPolicy: string): ProviderAdapter {
  return {
    id, name, kind: 'planned', capabilities, models, envKeys, dataPolicy,
    configured: () => false,
    async run() {
      throw new ProviderError(`${name} adapter is not yet implemented in this build`, id);
    },
  };
}

export const PLANNED: ProviderAdapter[] = [
  planned('google', 'Google (Gemini, Imagen, Veo)', ['text', 'vision', 'image', 'video'], [
    { id: 'gemini-pro', label: 'Gemini Pro', capability: ['text', 'vision'], price: {} },
    { id: 'imagen', label: 'Imagen', capability: ['image'], price: {} },
    { id: 'veo', label: 'Veo', capability: ['video'], price: {} },
  ], ['GOOGLE_API_KEY'], 'Vertex AI / Gemini API terms apply. To be reviewed when connected.'),
  planned('runway', 'Runway', ['video'], [{ id: 'gen-4', label: 'Gen-4 image-to-video', capability: ['video'], price: {} }], ['RUNWAY_API_KEY'], 'To be reviewed when connected.'),
  planned('kling', 'Kling', ['video'], [{ id: 'kling-video', label: 'Kling video', capability: ['video'], price: {} }], ['KLING_API_KEY'], 'To be reviewed when connected. Check data residency requirements.'),
  planned('seedance', 'Seedance', ['video'], [{ id: 'seedance', label: 'Seedance video', capability: ['video'], price: {} }], ['SEEDANCE_API_KEY'], 'To be reviewed when connected. Check data residency requirements.'),
  planned('elevenlabs', 'ElevenLabs', ['audio.tts', 'audio.sfx', 'audio.music'], [
    { id: 'eleven-multilingual', label: 'Multilingual voice', capability: ['audio.tts'], price: {} },
    { id: 'eleven-sfx', label: 'Sound effects', capability: ['audio.sfx'], price: {} },
    { id: 'eleven-music', label: 'Music', capability: ['audio.music'], price: {} },
  ], ['ELEVENLABS_API_KEY'], 'Voice cloning requires documented consent from the voice owner.'),
  planned('fal', 'fal.ai', ['image', 'video', 'model3d'], [{ id: 'fal-hosted', label: 'Hosted open models', capability: ['image', 'video', 'model3d'], price: {} }], ['FAL_KEY'], 'Model-specific licences apply to hosted open-weight models.'),
  planned('replicate', 'Replicate', ['image', 'video', 'audio.music', 'model3d'], [{ id: 'replicate-hosted', label: 'Hosted models', capability: ['image', 'video', 'audio.music', 'model3d'], price: {} }], ['REPLICATE_API_TOKEN'], 'Model-specific licences apply.'),
  planned('meshy', '3D generation (Meshy / Tripo class)', ['model3d'], [{ id: 'text-to-3d', label: 'Image/text to 3D', capability: ['model3d'], price: {} }], ['MESHY_API_KEY'], 'To be reviewed when connected.'),
  planned('custom', 'Custom enterprise endpoint', ['text', 'image', 'video'], [{ id: 'custom', label: 'Self-hosted / fine-tuned model', capability: ['text', 'image', 'video'], price: {} }], ['CUSTOM_MODEL_URL', 'CUSTOM_MODEL_TOKEN'], 'Runs in your infrastructure. Policy set by your organisation.'),
];

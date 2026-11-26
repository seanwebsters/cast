import type { Capability } from '@/lib/ai/types';
import type { Role } from '@/lib/auth/rbac';

export type NodeType = 'brief' | 'text' | 'script' | 'storyboard' | 'character_refs' | 'image' | 'video' | 'voiceover' | 'sound' | 'approval' | 'export';

export interface WfNode {
  id: string;
  type: NodeType;
  label: string;
  x: number;
  y: number;
  config: {
    model?: string;          // "provider:model" or "auto"
    instructions?: string;   // extra direction for language/image stages
    count?: number;          // batch size for image stages
    requiredRole?: Role;     // approval gates
    size?: '1024x1024' | '1536x1024' | '1024x1536';
  };
}
export interface WfEdge {
  from: string;
  to: string;
}
export interface WfGraph {
  nodes: WfNode[];
  edges: WfEdge[];
}

export interface NodeDef {
  type: NodeType;
  label: string;
  description: string;
  capability?: Capability;
  group: 'Input' | 'Writing' | 'Visual' | 'Motion' | 'Audio' | 'Control' | 'Output';
  /** Default model reference; 'auto' lets the gateway choose. */
  defaultModel?: string;
  batch?: boolean;
}

export const NODE_DEFS: Record<NodeType, NodeDef> = {
  brief: { type: 'brief', label: 'Creative brief', group: 'Input', description: 'The run’s brief, IP and characters. Every downstream stage inherits it.' },
  text: { type: 'text', label: 'Language step', group: 'Writing', capability: 'text', defaultModel: 'auto', description: 'Free-form writing step with your own instructions.' },
  script: { type: 'script', label: 'Script', group: 'Writing', capability: 'text', defaultModel: 'auto', description: 'Writes a short script that follows the IP’s tone and narrative rules.' },
  storyboard: { type: 'storyboard', label: 'Storyboard', group: 'Writing', capability: 'text', defaultModel: 'auto', description: 'Breaks the script into a shot list with framing and duration.' },
  character_refs: { type: 'character_refs', label: 'Character references', group: 'Input', description: 'Collects approved reference art for the characters in scope.' },
  image: { type: 'image', label: 'Image generation', group: 'Visual', capability: 'image', defaultModel: 'auto', batch: true, description: 'Generates key frames for storyboard shots, with character rules applied.' },
  video: { type: 'video', label: 'Video generation', group: 'Motion', capability: 'video', defaultModel: 'auto', description: 'Image-to-video for each key frame. Requires a video provider.' },
  voiceover: { type: 'voiceover', label: 'Voiceover', group: 'Audio', capability: 'audio.tts', defaultModel: 'auto', description: 'Narration from the script, using the character’s voice profile.' },
  sound: { type: 'sound', label: 'Sound design', group: 'Audio', capability: 'audio.sfx', defaultModel: 'auto', description: 'Ambience and effects. Requires a sound provider.' },
  approval: { type: 'approval', label: 'Creative approval', group: 'Control', description: 'Pauses the run until an authorised reviewer approves the outputs so far.' },
  export: { type: 'export', label: 'Final export', group: 'Output', description: 'Bundles every approved output of the run into a collection.' },
};
